// The Escape menu: resume, switch character, and the settings pages (the keys, with a primary
// and a secondary for every action, and the graphics, every knob the game has, applied live).
import { DEFAULT_BINDINGS, controlsActions, type Action, type Input } from '../core/input.ts';
import { DEFAULT_SETTINGS, saveSettings, type Settings } from '../core/settings.ts';
import { FX_KNOBS, fxPassDef, fxProductDef } from '../core/fxRegistry.ts';
import { INTERFACE, notifyBindingsChanged, onBindingsChanged, type Knob } from './hudPage.ts';
import { keyLabel } from './hud.ts';
import { GAMEPLAY } from './gameplayPage.ts';
import { FLORA } from './floraPage.ts';
import { VOLUMETRICS } from './volPage.ts';
import { QUALITY_KNOB, TIER_NAMES, screenScale, tierNearest, tierOf, tierValues, type TierName } from './qualityTiers.ts';
import { FROM_QUALITY, OWN_SETTINGS, ownNow, type OwnKey } from './qualityStarts.ts';
import { CLOUD_KNOBS, ownControls, ownHeldNote, ownIdleNote, ownWords } from './ownRows.ts';
import { GraphicsLayout, graphicsMarkup, wireGraphics } from './graphicsPage.ts';
import { multiplayerMarkup, type CharacterCopy } from './multiplayerPage.ts';
import { resetWindows } from './drag.ts';
import { keyGroups, labelParts, shortHint } from './menuWords.ts';
import { compilerVerdict, verdictNote } from '../core/shaderWatch.ts';
import { shapeDetailTopKm } from '../world/horizon/shapeWindow.ts';
import { MOVE_TUNE } from '../anim/moveTune.ts';
import { LAMP_SHADOWS } from '../world/lamps/lampTune.ts';

// The Interface page's knobs and the rebind note live in `hudPage.ts` so that a node test can read
// them without a browser; they are theirs to change and everything else's to import from here. The
// Multiplayer page is in `multiplayerPage.ts` for the same reason, and is re-exported from here too.
export { onBindingsChanged, notifyBindingsChanged } from './hudPage.ts';
export { MULTIPLAYER_PARTS, multiplayerMarkup, type CharacterCopy, type MultiplayerView } from './multiplayerPage.ts';

type Page = 'main' | 'controls' | 'gameplay' | 'graphics' | 'interface' | 'sound' | 'emotes' | 'multiplayer';

/**
 * What the multiplayer page needs from the game: the address and state of the line, who is here, and
 * this browser's own identity -- the key it made for itself, which can be copied to another machine, the
 * join word the address carries, and the one question the page ever has to ask (a character played in
 * two places at once).
 */
export interface NetSource {
  url(): string;
  status(): string;
  peers(): string[];
  connect(url: string): void;
  disconnect(): void;
  /** Off, waiting on the server's first word, an old relay, or a server that holds the world. */
  mode(): 'off' | 'waiting' | 'relay' | 'server';
  /** This player's public name: the same in every browser holding the same key. */
  player(): string;
  /** The key written out for copying into another browser. */
  exportKey(): string;
  /** Take a key copied out of another browser; the answer is the new player's name, or '' if it did not read as a key. */
  importKey(text: string): string;
  /** The join word on the address, which a server started with one will not have anyone without. */
  word(): string;
  setWord(word: string): void;
  /** A character the server and this browser disagree about, or null; both copies as each side holds them. */
  ask(): { character: string; browser: CharacterCopy; server: CharacterCopy } | null;
  /** Which copy of that character stands. */
  resolveAsk(take: 'browser' | 'server'): void;
}

/** What the emotes page needs from the game: the rig's emote clips, and the wheel's slots to read and write. */
export interface EmoteSource {
  choices(): { clip: string; label: string }[];
  slots(): (string | null)[];
  set(index: number, clip: string | null): void;
}

/**
 * What the Controls page says an action does: its own words, but the speed-up's as `move.vault` stands (Climbing II, phase 6, the
 * review's round): a sprint (under 'run' any run) into a low obstacle vaults it or dives over it and into a waist-high ledge clambers
 * onto it; under 'off', its other setting, nothing vaults and the words are the base commit's.
 */
function actionLabel(a: Action): string {
  if (a !== 'speedUp' || MOVE_TUNE.vault === 'off') return ACTION_LABELS[a];
  const into = MOVE_TUNE.vault === 'run' ? 'running or sprinting into' : 'sprinting into';
  return `Run, tap again to sprint (${into} a low obstacle: vault it or dive over it; into a waist-high ledge: clamber onto it; vehicle: boost)`;
}

const ACTION_LABELS: Record<Action, string> = {
  forward: 'Move forward (held into a steep face: climb it; on a wall: up; hanging: the way you look, up a ladder-like hold or showing a hop for Space; on a bar: swing forward; on a rope: climb up; on a pole: climb up, at its top onto a lip or a floor beside it)',
  back: 'Move back (on a wall: down; hanging: down a ladder-like hold, or showing a drop for Space; on a bar: swing back; on a rope: climb down; on a pole: climb down)',
  left: 'Strafe left (on a wall, a ledge or a bar: that way; on a rope: swing toward the view; on a pole: round it)',
  right: 'Strafe right (on a wall, a ledge or a bar: that way; on a rope: swing away from the view; on a pole: round it)',
  jump: 'Jump (hold: Force jump; on a wall or a ledge: climb up, hop, jump off; hanging: takes the hop shown, else a small jump off; on a bar: let go and fly on the swing; on a rope: let go, landing on a lip it flies to; on a pole: jump off the way you look, caught by a pole, bar or lip in reach)',
  crouch: 'Crouch (tap moving: roll; on a wall: let go; hanging: a tap drops to the lip beneath, held lets go; on a bar or a rope: drop straight down; on a pole: slide down, again to let go; under a low roof: duck further)',
  prone: 'Lie prone (along the ground, under anything over half a metre; again to get up where there is room; under a roof too low to duck the body lies down and gets up by itself)',
  kneel: 'Kneel',
  walk: 'Walk, held (on foot: the slowest pace)',
  speedUp: 'Run, tap again to sprint (vehicle: boost)',
  attack: 'Attack / fire',
  altAttack: 'Rapid fire (blaster)',
  block: 'Block (saber)',
  saberThrow: 'Throw saber / kick / cool or load the gun',
  saberToggle: 'Saber on and off',
  saberStyle: 'Next saber style / blaster',
  mount: 'Mount, dismount, elevator, climb (grab a lip, a bar, a rope or a pole, start a wall climb)',
  ship: 'Ship menu (in a ship)',
  switchClass: 'Switch class (developer)',
  map: 'Map',
  hideHud: 'Hide the interface, and show it again',
  inventory: 'Inventory',
  skills: 'Skills',
  datapad: 'Garage (vehicles, animals and ships)',
  spawner: 'Developer tools',
  freeLook: 'Free look (riding)',
  target: 'Next target (ship)',
  gunSeat: 'To the next gun, and back to the controls (at the controls of a ship whose guns turn)',
  noclip: 'Noclip fly',
  noclipFaster: 'Noclip faster',
  noclipSlower: 'Noclip slower',
  noclipDown: 'Noclip down (hold)',
  flashlight: 'Flashlight',
  grappleFire: 'Grapple: fire, or let go',
  reelIn: 'Grapple: reel in (hold)',
  reelOut: 'Grapple: reel out (hold)',
  grappleBoost: 'Grapple: boost off the line',
  grappleHaul: 'Grapple: haul in (hold)',
  fastForward: 'Fast-forward the day',
  altFire: 'Alternate fire (guns)',
  slot1: 'Slot 1',
  slot2: 'Slot 2',
  slot3: 'Slot 3',
  slot4: 'Slot 4',
  slot5: 'Slot 5',
  slot6: 'Slot 6',
  emoteWheel: 'Emote wheel (hold)',
  emote1: 'Emote 1',
  emote2: 'Emote 2',
  emote3: 'Emote 3',
  emote4: 'Emote 4',
  brake: 'Brake (adrift in space)',
  rollLeft: 'Roll left (adrift in space); lean left (racing a pod or a bike)',
  rollRight: 'Roll right (adrift in space); lean right (racing a pod or a bike)',
  wings: 'Open and close the wings (flying a ship)',
  raceMode: 'Racing mode (speeder bike)',
  repair: 'Repair engines (hold; racing a pod or a bike)',
  placeTurn: 'Turn what you are placing (hold and move the mouse; shift tips and rolls a prop)',
  placeLift: 'Raise or lower what you are placing (hold and move the mouse)',
  takeProp: 'Pick up a prop of yours (in hand: put it away; at your door: take the building down)',
  putAway: 'Put away a prop in hand, or give up a deed',
  // The dev server's alone: a release never lists the action (`controlsActions`), nor carries these words.
  placeLayer: import.meta.env.DEV ? 'Where what you are placing is kept (dev server only)' : '',
  trackGate: import.meta.env.DEV ? 'Drop a gate of the track being laid, where you ride (dev server only)' : '',
  debugMenu: 'Debug menu',
  waypoints: 'Waypoints (map tab)',
  journal: 'Journal (jobs, documents, the file)',
  group: 'Group (map tab)',
  answerYes: "Yes to another player's question (a group, a trip, a trade; only while it stands)",
  answerNo: "No to another player's question (only while it stands)",
  editor: import.meta.env.DEV ? 'World editor on and off (dev server only)' : '',
  editorUp: import.meta.env.DEV ? 'World editor: fly up (dev server only)' : '',
  editorDown: import.meta.env.DEV ? 'World editor: fly down (dev server only)' : '',
  editorPoint: import.meta.env.DEV ? 'World editor: free the cursor and take it back (dev server only)' : '',
  editorSearch: import.meta.env.DEV ? "World editor: the library's find box (dev server only)" : '',
  editorBody: import.meta.env.DEV ? 'World editor: stand your body where you look when you leave (dev server only)' : '',
  editorHold: import.meta.env.DEV ? 'World editor: hold the world still (dev server only)' : '',
  editorScale: import.meta.env.DEV ? 'World editor: hold to scale what is selected (dev server only)' : '',
  editorNeighbour: import.meta.env.DEV ? 'World editor: hold to snap flush to a neighbour (dev server only)' : '',
  editorNudgeFwd: import.meta.env.DEV ? 'World editor: nudge forward (dev server only)' : '',
  editorNudgeBack: import.meta.env.DEV ? 'World editor: nudge back (dev server only)' : '',
  editorNudgeLeft: import.meta.env.DEV ? 'World editor: nudge left (dev server only)' : '',
  editorNudgeRight: import.meta.env.DEV ? 'World editor: nudge right (dev server only)' : '',
  editorNudgeUp: import.meta.env.DEV ? 'World editor: nudge up (dev server only)' : '',
  editorNudgeDown: import.meta.env.DEV ? 'World editor: nudge down (dev server only)' : '',
  editorGridDown: import.meta.env.DEV ? 'World editor: a finer grid (with Shift, angle) (dev server only)' : '',
  editorGridUp: import.meta.env.DEV ? 'World editor: a coarser grid (with Shift, angle) (dev server only)' : '',
  editorSnap: import.meta.env.DEV ? 'World editor: snapping on and off (dev server only)' : '',
  editorGround: import.meta.env.DEV ? 'World editor: drop to the ground (with Shift, lean to it) (dev server only)' : '',
  editorFocus: import.meta.env.DEV ? 'World editor: look at what is selected (dev server only)' : '',
  editorHot1: import.meta.env.DEV ? 'World editor: hotbar 1 (with Shift, set it) (dev server only)' : '',
  editorHot2: import.meta.env.DEV ? 'World editor: hotbar 2 (dev server only)' : '',
  editorHot3: import.meta.env.DEV ? 'World editor: hotbar 3 (dev server only)' : '',
  editorHot4: import.meta.env.DEV ? 'World editor: hotbar 4 (dev server only)' : '',
  editorHot5: import.meta.env.DEV ? 'World editor: hotbar 5 (dev server only)' : '',
  editorHot6: import.meta.env.DEV ? 'World editor: hotbar 6 (dev server only)' : '',
  editorHot7: import.meta.env.DEV ? 'World editor: hotbar 7 (dev server only)' : '',
  editorHot8: import.meta.env.DEV ? 'World editor: hotbar 8 (dev server only)' : '',
  editorHot9: import.meta.env.DEV ? 'World editor: hotbar 9 (dev server only)' : '',
  editorGameView: import.meta.env.DEV ? 'World editor: game view, every mark hidden (dev server only)' : '',
  editorKeys: import.meta.env.DEV ? "World editor: the key sheet (dev server only)" : '',
  editorBrush: import.meta.env.DEV ? 'World editor: the scatter brush armed and let go (dev server only)' : '',
  editorSculpt: import.meta.env.DEV ? 'World editor: the sculpt brush armed and let go (dev server only)' : '',
  editorPaint: import.meta.env.DEV ? 'World editor: the paint brush armed and let go (dev server only)' : '',
  editorWater: import.meta.env.DEV ? 'World editor: the water tool armed and let go: lakes and falls (dev server only)' : '',
  editorPlaces: import.meta.env.DEV ? 'World editor: the places tool armed and let go: cities, places and no-build zones (dev server only)' : '',
  editorLights: import.meta.env.DEV ? "World editor: the lights tool armed and let go: the rooms' lights edited and put down (dev server only)" : '',
  editorCourse: import.meta.env.DEV ? 'World editor: the Course tool armed and let go: a race course drawn and its gates (dev server only)' : '',
};

/**
 * The two tables `keyName` looks a code up in. They are out here rather than inside it because the
 * name of a key is asked for on the frame path, and a table built inside the call is two objects
 * built again every time it is asked.
 */
const MOUSE_NAMES: Record<string, string> = { Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5' };
const KEY_NAMES: Record<string, string> = { Space: 'Space', Equal: '=', Minus: '-', Comma: ',', Period: '.', Slash: '/', Backquote: '`', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backslash: '\\', Tab: 'Tab', Enter: 'Enter', CapsLock: 'Caps Lock' };

/** "KeyW" reads as "W", "Mouse0" as "Left mouse", "ControlLeft" as "Left Ctrl". */
export function keyName(code: string): string {
  if (!code) return '—';
  if (MOUSE_NAMES[code]) return MOUSE_NAMES[code];
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1];
  m = /^Digit(\d)$/.exec(code);
  if (m) return m[1];
  m = /^Numpad(.+)$/.exec(code);
  if (m) return `Num ${m[1]}`;
  m = /^(Control|Shift|Alt|Meta)(Left|Right)$/.exec(code);
  if (m) return `${m[2]} ${m[1] === 'Control' ? 'Ctrl' : m[1]}`;
  m = /^Arrow(.+)$/.exec(code);
  if (m) return `${m[1]} arrow`;
  return KEY_NAMES[code] ?? code;
}

/** Grid a side; reach grows with it, so the texel shrinks either way. Matches WATER_SIM_DETAIL. */
const rippleDetail = [
  { value: 256, label: 'Low (50 cm, 128 m)' },
  { value: 512, label: 'Normal (38 cm, 192 m)' },
  { value: 768, label: 'High (29 cm, 224 m)' },
  { value: 1024, label: 'Ultra (25 cm, 256 m)' },
];

const GRAPHICS: { title: string; knobs: readonly Knob[] }[] = [
  {
    title: 'Picture',
    knobs: [
      // The quality tiers' slider (the GPU port's pass 1, wave 6, `qualityTiers.ts`): WebGPU's, left off the page on WebGL.
      QUALITY_KNOB,
      // The clouds' own, which follow it until they are moved (`ownRows.ts`): WebGPU's and our sky's.
      ...CLOUD_KNOBS,
      { key: 'renderScale', label: 'Render scale', hint: 'Resolution over the screen\'s. Below 1 is the biggest saving there is; above 1 sharpens at a steep cost.', kind: 'range', min: 0.5, max: 2, step: 0.05, format: (v) => `${v.toFixed(2)}×` },
      { key: 'fov', label: 'Field of view', hint: 'Degrees, upright. Aiming a blaster narrows it by the same amount as before.', kind: 'range', min: 45, max: 100, step: 1, format: (v) => `${v}°` },
      { key: 'exposure', label: 'Exposure', hint: 'How bright the picture comes out of tone mapping.', kind: 'range', min: 0.5, max: 2, step: 0.05, format: (v) => v.toFixed(2) },
      // The eye on WebGPU (pass 2, wave 2, `src/sky/exposure/`): these two in place of the row above, which WebGL keeps.
      { key: 'exposureStops', label: 'Exposure', hint: 'Brighter or darker than your eyes would make it, in stops: each stop doubles or halves the picture. Nought is the eye\'s own.', kind: 'range', min: -2, max: 2, step: 0.25, format: (v) => (v === 0 ? 'the eye\'s' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)} stops`) },
      { key: 'eyeAdapt', label: 'Eye adaptation', hint: 'On: the picture is made as bright as your eyes would make it, measured each moment and eased like an eye, quicker into light than into the dark; a dark night stays dark but readable, and a dark room opens up after a second or two. Off: the brightness follows the sun\'s height (and the moon\'s) instead of what you look at.', kind: 'select', options: [{ value: 1, label: 'On' }, { value: 0, label: 'Off: follows the sun' }] },
      { key: 'normalStrength', label: 'Normal map strength', hint: 'How strongly the surface detail maps bend the lighting: 0 is flat, 1 as the game has them, 2 doubled.', kind: 'range', min: 0, max: 2, step: 0.05, format: (v) => v.toFixed(2) },
      { key: 'fog', label: 'Fog', hint: 'Over the planet\'s own fog: thinner shows farther, thicker hides more (and what is hidden still draws).', kind: 'range', min: 0.2, max: 3, step: 0.1, format: (v) => `${v.toFixed(1)}×` },
      // The sky on WebGPU (pass 2, wave 1, `src/sky/skyMode.ts`): left off the page on WebGL, taken at the next start of the game.
      { key: 'skyAir', label: 'Sky', hint: "Ours: each world's own air, worked from its numbers, draws the sky, reddens and dims the sun's disc toward the horizon, and hazes the ground out to the very sky behind it (Tatooine's two suns among them). SWG's: the sky as the game drew it, its pictures of the sun and its fog. Taken at the next start of the game.", kind: 'select', options: [{ value: 1, label: 'Ours' }, { value: 0, label: "SWG's" }] },
      // The pass 3 clouds under our sky on WebGPU (`src/sky/clouds/`): left off the page on WebGL, greyed under SWG's sky.
      { key: 'skyClouds', label: 'Clouds (our sky)', hint: "Each world's own clouds, drawn in three dimensions under our sky: heaps, decks, towers and storms from the world's climate and the weather, rain falling only under its clouds, ships flying through them. Off: the sky's flat cloud pictures, as the game drew them. Not the Volumetrics section's older clouds, which are not drawn here. Turned on in play they appear once they are built, after a moment.", kind: 'toggle' },
    ],
  },
  {
    title: 'Shadows',
    knobs: [
      { key: 'shadows', label: 'Shadows', hint: 'The sun\'s cascaded shadow maps. Off is the second biggest saving.', kind: 'toggle' },
      { key: 'shadowMapSize', label: 'Shadow resolution', hint: 'The edge of each cascade\'s map. Each step doubles the memory; 4096 is crisp, 1024 is cheap.', kind: 'select', options: [{ value: 1024, label: '1024' }, { value: 2048, label: '2048' }, { value: 4096, label: '4096' }] },
      { key: 'shadowDistance', label: 'Shadow distance', hint: 'How far the sun\'s shadows reach. The shadows near you stay sharp at any distance; farther ones are softer, and longer costs a little more. In space the Space rays take them to 700 m at least.', kind: 'range', min: 80, max: 800, step: 20, format: (v) => `${v} m` },
      { key: 'shadowSoftness', label: 'Shadow softness', hint: 'Blur in map texels: 1 crisp, 3 soft.', kind: 'range', min: 1, max: 3, step: 0.1, format: (v) => v.toFixed(1) },
      { key: 'shadowCasterRadius', label: 'Smallest shadow caster', hint: 'Placed buildings and props at least this big (radius, metres) cast, what players put down included; trees and plants follow the Flora switches. Larger leaves out the small props, saving a draw call per cascade each.', kind: 'range', min: 0.5, max: 8, step: 0.1, format: (v) => `${v.toFixed(1)} m` },
      { key: 'roomLightSpots', label: 'Room lamps (spots)', hint: 'How many lamps with a cone a room can light beside its eight round lights: what the world editor puts down as a spot needs one. Every room shader is longer for each, and moving this builds them all again behind a short loading screen. 0 is the rooms as the game lit them.', kind: 'select', options: [{ value: 0, label: 'None' }, { value: 1, label: '1' }, { value: 2, label: '2' }, { value: 4, label: '4' }] },
      { key: 'roomLightShadows', label: 'Room light shadows', hint: 'How many of the lamps in a room have a shadow at once: people, tables, pillars and walls then stop their light. The brightest near you come first, and the others light as they did. In a cantina full of guests 8 lamps cost about 1.6 ms of the processor and 0.9 ms of the graphics card a frame, 2 lamps 1.2 and 0.4; in a small house 0.4 and 0.2. They take 16, 32 or 56 MB. Needs Shadows on. Moving this builds the rooms\' shaders again behind a loading screen: up to two minutes the first time, seconds after that.', kind: 'select', options: LAMP_SHADOWS.map((n) => ({ value: n, label: n === 0 ? 'None' : String(n) })) },
    ],
  },
  {
    // Straight from the effects registry, so a knob and its setting can never drift apart. An
    // effect that is not written yet keeps its key but hides its knob.
    title: 'Effects',
    // The volumetrics' own rows stand in their own sections just below, never here as well.
    knobs: FX_KNOBS.filter((k) => !k.group && (k.pass === null || fxPassDef(k.pass).live) && (!k.product || fxProductDef(k.product).live)),
  },
  // Air you can see, after the Effects: the master, its preset, and each effect's own switch and detail (`volPage.ts`).
  ...VOLUMETRICS,
  {
    // Scene content like the weather below: it works with the effects off, and its cost is fixed
    // per frame rather than per pixel of water on screen.
    title: 'Water',
    knobs: [
      { key: 'waterRipples', label: 'Interactive ripples', kind: 'toggle', requires: [], hint: 'Wading, swimming and boats push the surface about, and the ripple takes the shape of the thing that made it: two lines from a person\'s legs, a bow wave and a wake off a hull. As it ships a ring spreads outward at about two thirds of a metre a second and the surface swings roughly once a second. Off, the water keeps its swell, its wind ripples and its shore foam.' },
      { key: 'waterRippleDetail', label: 'Ripple detail', kind: 'select', options: rippleDetail, requires: ['waterRipples'], hint: 'How fine the surface is worked out and how far around you it is worked out at all: the two numbers on each setting are the size of a patch and the width of the square that follows you. Finer resolves a footstep; coarser costs less and is hard to tell apart on open water. A ripple of a given size now travels and dies at the same rate whatever this is set to; what a finer setting buys is a smaller ripple, which is a slightly quicker one. The cost is the same whether you are looking at a puddle or an ocean.' },
      { key: 'waterRippleHeight', label: 'Ripple height', kind: 'range', min: 0, max: 2, step: 0.05, format: (v) => `${v.toFixed(2)}×`, requires: ['waterRipples'], hint: 'How tall the ripples stand: 1× is half a metre at a full swing, and a body sunk to its waterline pulls the surface down 27.5 cm of it as it ships. Lower reads as a calm, heavy sea; higher makes every wake and footfall stand out, which is useful for seeing what the water is doing and overdone as a rule.' },
      { key: 'waterRipplePersistence', label: 'Ripple persistence', kind: 'range', min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, requires: ['waterRipples'], hint: 'How long a ripple lives before the water settles, measured as the time it takes to fall to half its height: about three quarters of a second at 0, a second and a half at halfway, four and a third seconds at the 85% this starts at and some twenty-three seconds at the top, where a wake hangs behind a boat for a long stretch and ripples cross and interfere. The same number is also the spring that pulls the surface flat, so it decides how lively the water is: at the bottom a ripple barely leaves where it was made, at the top it carries three times as far. The last quarter of the slider is where most of it happens.' },
      { key: 'waterRibbons', label: 'Lava falls (the terrain\'s ribbons)', kind: 'toggle', requires: [], hint: 'The strips of lava the terrain lays down a slope, each starting from its own pool -- Mustafar\'s thirty-three falls and rivers of lava, which this game never drew -- drawn in the lava\'s own look (one of their two looks is not in the converted packs and stands in as the world\'s own lava). Off to begin with. They are a look and nothing more: they do not burn, and what stands in them is not in lava. Off, the world is as it always was here.' },
    ],
  },
  {
    // Scene content, not an effect: it works with the effects off, and nothing here recompiles a shader.
    title: 'Weather',
    knobs: [
      { key: 'weather', label: 'Weather', kind: 'toggle', requires: [], hint: 'Rain, dust storms and snow where and when the planet has them, from the game\'s own environment rows. It changes every so often, the same for everyone at the same moment. Off, the sky still follows the area you stand in.' },
      { key: 'weatherDensity', label: 'Rain and dust density', kind: 'range', min: 0.25, max: 1.5, step: 0.05, format: (v) => `${v.toFixed(2)}×`, requires: ['weather'], hint: 'How much falls around you: 1 as the game has it. Heavy rain seen from below is the costliest thing the weather draws.' },
      { key: 'rainOpacity', label: 'Rain opacity', kind: 'range', min: 0.1, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, requires: ['weather'], hint: 'How solid the falling rain looks. 100% is the game\'s own sheets, which hide a lot of the view in a heavy storm; lower lets the world show through. Dust and snow are not changed.' },
      { key: 'wetSurfaces', label: 'Wet ground', kind: 'toggle', requires: ['weather'], hint: 'Rain darkens and glosses what it falls on, leaves puddles with rings, and dries slowly after. Snow settles on what faces up. Nothing under a roof gets wet.' },
      { key: 'lightningFlashes', label: 'Lightning flashes', kind: 'toggle', requires: [], hint: 'Storm clouds light up from inside, the great ones most often, and light the land under them for that moment. Never more than three flashes in any one second, and never red. Turn this off if flashing lights harm you: none then shows in any cloud or on the land.' },
      { key: 'weatherForce', label: 'Hold the weather', kind: 'select', requires: ['weather'], options: [{ value: -1, label: 'As the planet has it' }, { value: 0, label: 'Clear' }, { value: 1, label: 'Light' }, { value: 2, label: 'Moderate' }, { value: 3, label: 'Heavy' }, { value: 4, label: 'Storm' }], hint: 'Holds one level of the area\'s own rows (Mustafar has three). Others on the relay keep the shared schedule; the corner of the screen says it is held.' },
      { key: 'weatherKind', label: 'Weather kind', kind: 'select', requires: ['weather'], options: [{ value: 0, label: 'The area\'s own' }, { value: 1, label: 'Rain' }, { value: 2, label: 'Dust storm' }, { value: 3, label: 'Snow' }], hint: 'Falls this kind instead of the area\'s own, at the same level: rain on Tatooine, snow anywhere. The sky and fog stay the area\'s own.' },
      { key: 'lifeDay', label: 'Life Day', kind: 'select', requires: ['weather'], options: [{ value: -1, label: 'In season (15 Dec to 5 Jan)' }, { value: 1, label: 'Always' }, { value: 0, label: 'Never' }], hint: 'The Life Day areas (snow round Doaba Guerfel on Corellia) with their own sky and snow. The snow on the ground and the Life Day trees and candies (Mos Espa, Wayfar, Dearic, Doaba Guerfel) follow at your next arrival.' },
      // The holidays' dressing (`src/world/holidays.ts`): each its own switch beside Life Day's, needing no weather.
      { key: 'halloween', label: 'Galactic Moon Festival', kind: 'select', requires: [], options: [{ value: -1, label: 'In season (20 Oct to 4 Nov)' }, { value: 1, label: 'Always' }, { value: 0, label: 'Never' }], hint: "Halloween's dressing in Mos Eisley and Moenia: lanterns, burning men, gravestones, dead trees, spiders, ghost fog and the screams in the night, from the game's own tables. The season is ours, about the game's own festival. It stands from your next arrival." },
      { key: 'loveday', label: 'Love Day', kind: 'select', requires: [], options: [{ value: -1, label: 'In season (7 to 21 Feb)' }, { value: 1, label: 'Always' }, { value: 0, label: 'Never' }], hint: "Love Day's fountains at Tyrena, Kaadara and on Endor. The season is ours, about the game's own. It stands from your next arrival." },
      { key: 'empireday', label: 'Empire Day', kind: 'select', requires: [], options: [{ value: -1, label: 'In season (1 to 21 May)' }, { value: 1, label: 'Always' }, { value: 0, label: 'Never' }], hint: "Empire Day's ceremonies (the Emperor's statue in Theed, an Imperial outpost on Lok, a fortress on Yavin 4), the Rebels' Remembrance Day (Coronet's fountain and X-wing, a hideout on Corellia, Nym's) and the shuttle crash and landing sites on Corellia, Talus, Rori and Yavin 4. The season is ours. It stands from your next arrival." },
    ],
  },
  {
    // Space: scene content again, and nothing here recompiles a shader.
    title: 'Space',
    knobs: [
      { key: 'nebulaLightningDamage', label: 'Nebula lightning damages ships', kind: 'toggle', hint: 'A strike inside a nebula drains the shield on the side of the ship it passes, never the armour or the hull, at a quarter of the numbers the game\'s own tables carry. Off, lightning only flashes.' },
      { key: 'nebulaOpacity', label: 'Nebula opacity', kind: 'range', min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, hint: 'How solid the nebulae are: their glowing and misty sheets seen from outside and the haze around you inside one, together, and how much a nebula you are in dims the sun\'s flare. 100% is as they are drawn and 0% hides them; it starts at 10%. Their lightning still strikes.' },
      // Pass 2, wave 4b (`src/space/nebulaForm.ts`): WebGPU's alone, left off the page on WebGL (its nebulae are the sheets).
      { key: 'nebulaForm', label: 'Nebulae', kind: 'select', options: [{ value: -1, label: 'By quality (Sheets below High)' }, { value: 0, label: 'Off' }, { value: 1, label: 'Sheets' }, { value: 2, label: 'Volumes' }], hint: "Sheets: the game's own glowing and misty sheets. Volumes: the sheets, and a zone's great clouds of gas drawn as true volumes, lit from within and by the sun, at half the screen's resolution (Kessel's Maelstrom round the Maw); the dearest, so only High and Ultra start on them. Off: none drawn, though their lightning still strikes. Every way is prepared behind the loading screen, so moving this builds nothing." },
    ],
  },
  {
    title: 'Distance and detail',
    knobs: [
      { key: 'pictureSharpness', label: 'Model picture sharpness', hint: "How sharp the pictures on buildings and objects are. Half leaves out each picture's largest size and takes about a quarter of the graphics card's memory for them; Quarter leaves out the two largest and takes about a sixteenth.", kind: 'select', options: [{ value: 0, label: 'Full' }, { value: 1, label: 'Half' }, { value: 2, label: 'Quarter' }] },
      { key: 'objectReach', label: 'Object reach', hint: 'How far buildings and props load, over the game\'s own ranges. Less loads less and streams faster.', kind: 'range', min: 0.4, max: 1.6, step: 0.05, format: (v) => `${v.toFixed(2)}×` },
      { key: 'terrainRadius', label: 'Ground detail radius', hint: 'Detailed ground chunks each way around you. The coarse far ground continues past them.', kind: 'range', min: 3, max: 9, step: 1, format: (v) => `${v} chunks` },
      { key: 'farRadius', label: 'Far ground radius', hint: 'Coarse far tiles each way: the horizon.', kind: 'range', min: 3, max: 9, step: 1, format: (v) => `${v} tiles` },
      { key: 'farRings', label: 'Far ground: rings to the horizon', hint: "On, the far ground is drawn from the world's bake as rings out to the Terrain distance (npm run swg -- horizon assets-private --only=<world> makes a world's bake); off, as tiles out to the Far ground radius. Changed in play behind a short loading screen.", kind: 'toggle' },
      { key: 'terrainDistance', own: true, label: OWN_SETTINGS.terrainDistance.label, hint: "How far the rings reach. At Low and Medium the planet's fog takes it over where it is thicker, and without reversed depth it stops at 4.9 km.", kind: 'range', min: OWN_SETTINGS.terrainDistance.min, max: OWN_SETTINGS.terrainDistance.max, step: 0.5, format: (v) => `${v.toFixed(1)} km`, requires: ['farRings'] },
      { key: 'groundDetailDistance', label: 'Ground detail distance', hint: "How far the rings draw the ground exactly as the near ground draws it (its pictures, their alternates, the masks between them, the colour map's tint, the bumps and the gloss); past it they fade, over the last half of it, into each 4 m tile's average colour. Further costs more of the card's memory (about 7 MB at 1.2 km, 21 MB at 2.5 km, 71 MB at 5 km) and of its time.", kind: 'range', min: 0.5, max: 6, step: 0.1, format: (v) => `${v.toFixed(1)} km`, requires: ['farRings'] },
      { key: 'terrainShapeWindow', label: 'Terrain shape window', hint: "How much of the near ground's own 2 m heights the rings keep round you: 1,024 samples a side (2 km, the Terrain shape detail to 0.7 km) or 2,048 (4 km, to 1.55 km), at about 18 MB more on the card, about 28 MB more of the computer's memory and four times the terrain worker's time to fill it as you move; going back to 1,024 holds the Terrain shape detail at 0.7 km. Changed in play behind a short loading screen.", kind: 'select', options: [{ value: 1024, label: '1,024 (2 km)' }, { value: 2048, label: '2,048 (4 km)' }], redraws: true, requires: ['farRings'] },
      { key: 'terrainShapeDetail', label: 'Terrain shape detail', hint: "How far the rings keep the near ground's own 2 m shape past the detailed ground, from the very heights the near ground stands on; past it they give way to 4 m and then 8 m, never coarser than they were without it. 0 is the rings' shape of before. Further costs more triangles; 0.7 km is as far as the heights kept round you reach with the Terrain shape window at 1,024, 1.55 km at 2,048. Where the world is baked at 4 m (npm run swg -- horizon assets-private --only=<world> --step=4) the rings take 4 m to twice this and 8 m to twice that.", kind: 'range', min: 0, max: 0.7, maxOf: (s) => shapeDetailTopKm(s.terrainShapeWindow), step: 0.05, format: (v) => (v > 0 ? `${v.toFixed(2)} km` : 'off'), requires: ['farRings'] },
      { key: 'mobileCap', label: 'Spawned creatures and NPCs', hint: 'How many the developer tools may have out at once. Each one is a body, a skeleton and its animation.', kind: 'range', min: 5, max: 150, step: 5, format: (v) => `${v}` },
      { key: 'mobileAnimRange', label: 'Creature animation range', hint: 'Past this they hold their pose until they come nearer. Their shadows and their movement carry on.', kind: 'range', min: 60, max: 400, step: 20, format: (v) => `${v} m` },
    ],
  },
  // The plants: scene content, and nothing here builds a shader program in play (`floraPage.ts`).
  FLORA,
];

/**
 * Sound. A master and a slider per layer, so the beds can be turned down without losing the feet,
 * and the switches are the things a player may simply not want at all. Sound starts on the first
 * click, which the browser requires; until then the beds keep their own clocks and come in where
 * they have reached.
 */
const SOUND: { title: string; knobs: readonly Knob[] }[] = [
  {
    title: 'Volume',
    knobs: [
      { key: 'soundMaster', label: 'Master', kind: 'range', min: 0, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, hint: 'Everything. At 0 the game is silent.' },
      { key: 'soundAmbience', label: 'Ambience', kind: 'range', min: 0, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, requires: ['soundMaster'], hint: 'The area\'s own day and night beds, the rooms\' beds, and the sounds the game places in the world: crowds, cantina bands, fires, waterfalls, machinery.' },
      { key: 'soundEffects', label: 'Effects', kind: 'range', min: 0, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, requires: ['soundMaster'], hint: 'Weapons, explosions, machines and things you use.' },
      { key: 'soundVoices', label: 'Creatures and voices', kind: 'range', min: 0, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, requires: ['soundMaster'], hint: 'Creatures, people and droids, and your own emotes.' },
      { key: 'soundFootsteps', label: 'Footsteps', kind: 'range', min: 0, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, requires: ['soundMaster'], hint: 'Feet on sand, rock, metal, wood, snow and water, yours and everyone else\'s.' },
      { key: 'soundVehicles', label: 'Vehicles and ships', kind: 'range', min: 0, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, requires: ['soundMaster'], hint: 'Speeder and ship engines, and the sounds a ship makes around you.' },
      { key: 'soundInterface', label: 'Interface', kind: 'range', min: 0, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, requires: ['soundMaster'], hint: 'The panels\' own clicks, from the game\'s own interface table. These never give way to a fight.' },
    ],
  },
  {
    title: 'How it sounds',
    knobs: [
      { key: 'soundHeadphones', label: 'Headphones', kind: 'toggle', hint: 'Places each sound around your head rather than across two speakers. It costs a little more, and it is worth it on headphones only.' },
      { key: 'soundRoomEcho', label: 'Room echo', kind: 'toggle', hint: 'A little echo indoors, stronger in the tall halls. The game marks which rooms are halls; how much echo they get is ours, so turn it off if it sounds wrong.' },
      { key: 'soundInBackground', label: 'Keep playing in the background', kind: 'toggle', hint: 'Off, the game falls silent when you switch to another tab and picks up where it was when you come back.' },
      { key: 'soundSabers', label: 'Lightsaber sounds', kind: 'choice', choices: [{ value: 'jka', label: 'Jedi Academy\'s' }, { value: 'swg', label: 'The game\'s own' }], hint: 'Which hums, ignitions and swings the blades use. Both are converted.' },
    ],
  },
];

const CONTROLS: Knob[] = [
  { key: 'sensitivity', label: 'Mouse sensitivity', hint: 'Look speed; 1 is the game\'s own.', kind: 'range', min: 0.2, max: 3, step: 0.05, format: (v) => `${v.toFixed(2)}×` },
  { key: 'invertY', label: 'Invert mouse Y', hint: 'Push forward to look down.', kind: 'toggle' },
];

export class Menu {
  readonly root: HTMLElement;
  private page: Page = 'main';
  private capturing: { action: Action; slot: number; button: HTMLButtonElement } | null = null;
  onResume: () => void = () => {};
  onSwitchCharacter: () => void = () => {};
  /** The debug menu asked for from here: the game shuts this menu and opens that one, without the pointer. */
  onDebugMenu: () => void = () => {};
  /** The developer's tools asked for from here, the same way. */
  onTools: () => void = () => {};
  /** Whether this player has the developer's tools: with no, neither their buttons nor their key's row is here. */
  toolsHere: () => boolean = () => true;
  /** A setting moved: the game applies it. */
  onSetting: (key: keyof Settings, value: number | boolean | string) => void = () => {};
  /**
   * The quality slider moved to a tier (the GPU port's pass 1, wave 6): the game writes every setting of it into these settings,
   * saves them and applies them behind its notice (`App.applyQualityTier`). Null with no game: the menu writes them itself.
   */
  onTier: ((tier: TierName) => void) | null = null;
  /** A panel's own click, played by the game's interface sounds. */
  onUiSound: (action: 'panelOpen' | 'panelClose' | 'confirm' | 'select' | 'rollover' | 'increment') => void = () => {};
  /**
   * What the game has to say about a knob beside its hint, and whether it is greyed for a reason of its own: the
   * volumetrics master turned on in play says "from the next arrival", and greys "off at load" when the module was
   * never constructed (`localStorage['swg.vol'] = '0'`). Null for nothing. `hide` leaves the row out (a row of the other renderer's:
   * WebGPU's Smoothing on WebGL).
   */
  knobState: (key: keyof Settings) => { note?: string; off?: string; hide?: boolean } | null = () => null;

  /** The emotes page's source, given by the game once a character is up. */
  emotes: EmoteSource | null = null;
  /** The multiplayer page's source. */
  net: NetSource | null = null;

  private readonly input: Input;
  private readonly settings: Settings;
  /** The Graphics page's sub-tab, find and folds (`graphicsPage.ts`), kept between its drawings. */
  private readonly gfx = new GraphicsLayout();

  constructor(parent: HTMLElement, input: Input, settings: Settings) {
    this.input = input;
    this.settings = settings;
    this.root = document.createElement('div');
    this.root.id = 'menu';
    this.root.className = 'overlay hidden';
    this.root.innerHTML = `
      <div class="menu-panel">
        <nav class="menu-nav">
          <h1>SWG3JS</h1>
          <button data-page="main" class="on">Menu</button>
          <button data-page="controls">Controls</button>
          <button data-page="gameplay">Gameplay</button>
          <button data-page="graphics">Graphics</button>
          <button data-page="interface">Interface</button>
          <button data-page="sound">Sound</button>
          <button data-page="emotes">Emotes</button>
          <button data-page="multiplayer">Multiplayer</button>
          <div class="menu-spacer"></div>
          <button class="tools-nav">Developer tools <b></b></button>
          <button class="debug-nav">Debug <b></b></button>
          <button class="resume-nav">Resume <b>Esc</b></button>
        </nav>
        <div class="menu-body"></div>
      </div>`;
    parent.appendChild(this.root);
    // The rest of an explanation opens on a click and stays open: nothing under the mouse moves until it is asked to.
    this.root.addEventListener('click', (e) => {
      const more = (e.target as HTMLElement).closest<HTMLElement>('.more-btn');
      if (more) this.openMore(more, more.getAttribute('aria-expanded') !== 'true');
    });
    this.root.querySelector('.debug-nav')!.addEventListener('click', () => {
      this.onUiSound('confirm');
      this.onDebugMenu();
    });
    this.root.querySelector('.tools-nav')!.addEventListener('click', () => {
      this.onUiSound('confirm');
      this.onTools();
    });
    // The debug menu's key on its button, spelled as the display spells a cap, and spelled again
    // whenever a key is rebound (from the Controls page or the console); the developer's tools' the same way.
    const debugCap = this.root.querySelector<HTMLElement>('.debug-nav b')!;
    const toolsCap = this.root.querySelector<HTMLElement>('.tools-nav b')!;
    const drawDebugCap = () => {
      const cap = keyLabel(this.input.bindings.debugMenu[0] ?? '');
      if (debugCap.textContent !== cap) debugCap.textContent = cap;
      toolsCap.textContent = keyLabel(this.input.bindings.spawner[0] ?? '');
    };
    drawDebugCap();
    onBindingsChanged(drawDebugCap);
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.menu-nav button[data-page]')) {
      b.addEventListener('click', () => {
        this.onUiSound('select');
        this.showPage(b.dataset.page as Page);
      });
      b.addEventListener('pointerenter', () => this.onUiSound('rollover'));
    }
    this.root.querySelector('.resume-nav')!.addEventListener('click', () => {
      this.onUiSound('confirm');
      this.onResume();
    });
    // Key capture for the bindings: the next key or mouse button pressed is the one.
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    window.addEventListener('mousedown', (e) => this.onMouse(e), true);
    window.addEventListener('contextmenu', (e) => {
      if (this.capturing) e.preventDefault();
    });
  }

  /** The developer's tools' buttons, down the side and on the first page, here or gone as the tools are now: a page drawn, their switch moved, or a server's word of them come. */
  drawTools(): void {
    for (const b of this.root.querySelectorAll('.tools-nav, .tools-open')) b.classList.toggle('hidden', !this.toolsHere());
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  /** Whether it is open on the page the display is set on, behind which the display is to be seen. */
  get showsDisplay(): boolean {
    return this.open && this.page === 'interface';
  }

  /** The Graphics page drawn again where it stands, when it is the one showing: a setting it shows moved from the console. */
  redrawGraphics(): void {
    if (this.open && this.page === 'graphics') this.showPage('graphics');
  }

  /** Its first page written while it is shut, for it to be shown once where nobody sees it (`WindowFrames.rehearse`). */
  prepare(): void {
    if (!this.open) this.showPage('main', true);
  }

  show(page: Page = 'main'): void {
    const was = this.open;
    this.root.classList.remove('hidden');
    this.showPage(page, !was);
    if (!was) this.onUiSound('panelOpen');
  }

  hide(): void {
    const was = this.open;
    this.cancelCapture();
    this.root.classList.add('hidden');
    // A find on the Graphics page lasts while the menu stands on it.
    this.gfx.find = '';
    if (was) this.onUiSound('panelClose');
  }

  /**
   * A page shown, or the one that stands written again, which a switch other rows wait on, a key moved and a reset all do: that one
   * keeps where it was scrolled to, the explanations opened in it and what was looked for among the keys. Another page begins at
   * its top, and so does any as the menu opens (`fresh`).
   */
  private showPage(page: Page, fresh = false): void {
    this.cancelCapture();
    if (page !== 'graphics') this.gfx.find = '';
    const body = this.root.querySelector<HTMLElement>('.menu-body')!;
    const again = !fresh && page === this.page;
    const scroll = again ? body.scrollTop : 0;
    const find = again ? (body.querySelector<HTMLInputElement>('.key-find')?.value ?? '') : '';
    const opened = new Set(again ? [...body.querySelectorAll('.more.open')].map((m) => m.textContent) : []);
    this.page = page;
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.menu-nav button[data-page]')) b.classList.toggle('on', b.dataset.page === page);
    // What a slider does is looked at in the world, so nothing is done to it behind these two; and the display stays up behind its own
    // (`windowFrames.ts` reads both).
    this.root.classList.toggle('clear', page === 'graphics' || page === 'interface');
    this.root.classList.toggle('shows-display', page === 'interface');
    this.drawPage(page, body);
    for (const m of body.querySelectorAll<HTMLElement>('.more')) if (opened.has(m.textContent)) this.openMore(m.nextElementSibling as HTMLElement, true);
    if (find) {
      const box = body.querySelector<HTMLInputElement>('.key-find')!;
      box.value = find;
      box.dispatchEvent(new Event('input'));
    }
    body.scrollTop = scroll;
  }

  /** The rest of an explanation shown or folded away again, by its button. */
  private openMore(more: HTMLElement, open: boolean): void {
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? 'Less' : 'More';
    (more.previousElementSibling as HTMLElement).classList.toggle('open', open);
  }

  private drawPage(page: Page, body: HTMLElement): void {
    if (page === 'main') {
      body.innerHTML = `
        <h2>Paused</h2>
        <div class="menu-actions">
          <button class="big resume">Resume</button>
          <button class="big switch">Switch character</button>
          <button class="big" data-page="controls">Controls</button>
          <button class="big" data-page="gameplay">Gameplay</button>
          <button class="big" data-page="graphics">Graphics</button>
          <button class="big" data-page="interface">Interface</button>
          <button class="big" data-page="sound">Sound</button>
          <button class="big" data-page="emotes">Emotes</button>
          <button class="big" data-page="multiplayer">Multiplayer</button>
          <button class="big tools-open">Developer tools</button>
          <button class="big debug-open">Debug menu</button>
        </div>
        <p class="menu-hint">The world keeps turning behind this; the character stands still. Settings are kept in this browser.</p>`;
      body.querySelector('.debug-open')!.addEventListener('click', () => {
        this.onUiSound('confirm');
        this.onDebugMenu();
      });
      body.querySelector('.tools-open')!.addEventListener('click', () => {
        this.onUiSound('confirm');
        this.onTools();
      });
      body.querySelector('.resume')!.addEventListener('click', () => {
        this.onUiSound('confirm');
        this.onResume();
      });
      body.querySelector('.switch')!.addEventListener('click', () => {
        this.onUiSound('confirm');
        this.onSwitchCharacter();
      });
      for (const b of body.querySelectorAll<HTMLButtonElement>('button[data-page]')) {
        b.addEventListener('click', () => {
          this.onUiSound('select');
          this.showPage(b.dataset.page as Page);
        });
      }
    } else if (page === 'controls') {
      body.innerHTML = `<h2>Controls</h2>${this.knobRows(CONTROLS)}<h3>Keys <span>click a key to change it · Backspace clears it · Esc keeps it</span></h3><input class="key-find" type="search" placeholder="Find a key or an action" autocomplete="off" spellcheck="false" />${this.keyRows()}<div class="menu-actions"><button class="reset-keys">Reset keys to defaults</button></div>`;
      this.wireKnobs(body);
      this.wireKeys(body);
      body.querySelector('.reset-keys')!.addEventListener('click', () => {
        this.input.resetBindings();
        notifyBindingsChanged();
        this.showPage('controls');
      });
    } else if (page === 'multiplayer') {
      const net = this.net;
      const peers = net?.peers() ?? [];
      const mode = net?.mode() ?? 'off';
      const ask = net?.ask() ?? null;
      body.innerHTML = multiplayerMarkup({ url: net?.url() ?? '', word: net?.word() ?? '', status: net?.status() ?? 'off', mode, player: net?.player() ?? '', peers, ask });
      const input = body.querySelector<HTMLInputElement>('.server')!;
      const word = body.querySelector<HTMLInputElement>('.word')!;
      body.querySelector('.connect')!.addEventListener('click', () => {
        // The word is kept before the address, since connecting is what proves it.
        net?.setWord(word.value.trim());
        net?.connect(input.value.trim());
        // Its answer, where the page is still looked at.
        window.setTimeout(() => {
          if (this.open && this.page === 'multiplayer') this.showPage('multiplayer');
        }, 600);
      });
      body.querySelector('.disconnect')!.addEventListener('click', () => {
        net?.disconnect();
        this.showPage('multiplayer');
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') body.querySelector<HTMLButtonElement>('.connect')!.click();
      });
      if (ask) {
        body.querySelector('.keep-local')!.addEventListener('click', () => {
          this.onUiSound('confirm');
          net?.resolveAsk('browser');
          this.showPage('multiplayer');
        });
        body.querySelector('.keep-server')!.addEventListener('click', () => {
          this.onUiSound('confirm');
          net?.resolveAsk('server');
          this.showPage('multiplayer');
        });
      }
      const keyNote = body.querySelector<HTMLElement>('.key-note')!;
      body.querySelector('.copy-key')!.addEventListener('click', () => {
        const key = net?.exportKey() ?? '';
        // The clipboard is not there on every page (it wants a secure context too), so the key is shown
        // to be copied by hand when it refuses rather than the button doing nothing.
        const shown = () => {
          keyNote.textContent = 'copy it by hand:';
          this.showKey(body, key);
        };
        try {
          void navigator.clipboard.writeText(key).then(() => (keyNote.textContent = 'copied'), shown);
        } catch {
          shown();
        }
      });
      body.querySelector('.show-key')!.addEventListener('click', () => this.showKey(body, net?.exportKey() ?? ''));
      const useNote = body.querySelector<HTMLElement>('.use-note')!;
      const useButton = body.querySelector<HTMLButtonElement>('.use-key')!;
      const keyIn = body.querySelector<HTMLInputElement>('.key-in')!;
      let armed = false;
      useButton.addEventListener('click', () => {
        if (!armed) {
          // Asked twice, because this makes the browser somebody else: everything it owns stays where it
          // is, but a server will not know it as the player it was.
          armed = true;
          useButton.textContent = 'Really? This browser becomes that player';
          useNote.textContent = 'click again to go on';
          return;
        }
        const who = net?.importKey(keyIn.value) ?? '';
        armed = false;
        if (!who) {
          useButton.textContent = 'Use this key';
          useNote.textContent = 'those words are not a key';
          return;
        }
        this.onUiSound('confirm');
        this.showPage('multiplayer');
        // Said on the page that has just been built again, since a line already open still holds the
        // claim the player before this one made: the server does not know this player until Connect.
        const note = this.root.querySelector<HTMLElement>('.use-note');
        if (note) note.textContent = net?.mode() === 'server' ? `now ${who} · press Connect again to join as this player` : `now ${who}`;
      });
    } else if (page === 'gameplay') {
      body.innerHTML = `<h2>Gameplay</h2><p class="menu-hint">How the game plays. Everything the world stands for you to fight has its own numbers from the game's data; the knob here is ours, it moves them live, and it is kept in this browser.</p>${GAMEPLAY.map((g) => `<h3>${g.title}</h3>${this.knobRows(g.knobs)}`).join('')}<div class="menu-actions"><button class="reset-gameplay">Reset gameplay to defaults</button></div>`;
      this.wireKnobs(body);
      body.querySelector('.reset-gameplay')!.addEventListener('click', () => {
        for (const g of GAMEPLAY) for (const k of g.knobs) this.setValue(k.key, DEFAULT_SETTINGS[k.key] as number | boolean | string);
        this.showPage('gameplay');
      });
    } else if (page === 'sound') {
      body.innerHTML = `<h2>Sound</h2><p class="menu-hint">Sound starts on your first click, as browsers require. Every sample, and every volume, pitch and gap inside it, is the game's own; how loudness falls off with distance, how many sounds play at once and the room echo are ours.</p>${SOUND.map((g) => `<h3>${g.title}</h3>${this.knobRows(g.knobs)}`).join('')}<div class="menu-actions"><button class="reset-sound">Reset sound to defaults</button></div>`;
      this.wireKnobs(body);
      body.querySelector('.reset-sound')!.addEventListener('click', () => {
        for (const g of SOUND) for (const k of g.knobs) this.setValue(k.key, DEFAULT_SETTINGS[k.key] as number | boolean | string);
        this.showPage('sound');
      });
    } else if (page === 'interface') {
      // What this browser costs to build one shader program, in the player's own words, and only
      // once it has been measured -- which happens behind the first loading screen and never in
      // play. It is a readout and not a knob: there is nothing here to set, and on a machine with
      // nothing wrong with it the line is one cheerful sentence. It wears the page's own hint
      // style, so it takes no colour of its own.
      const machine = verdictNote(compilerVerdict());
      const machineNote = machine ? `<p class="menu-hint">${machine}</p>` : '';
      body.innerHTML = `<h2>Interface</h2><p class="menu-hint">None of the game's own interface is used: every line, arc, bar, square and glyph on the screen is drawn here, and every number on this page is ours. The keys a slot or an action shows are the keys you have bound, which you set under Controls.</p>${machineNote}${INTERFACE.map((g) => `<h3>${g.title}</h3>${this.knobRows(g.knobs)}`).join('')}<div class="menu-actions"><button class="reset-hud">Reset the display and every window to defaults</button></div>`;
      this.wireKnobs(body);
      body.querySelector('.reset-hud')!.addEventListener('click', () => {
        for (const g of INTERFACE) for (const k of g.knobs) this.setValue(k.key, DEFAULT_SETTINGS[k.key] as number | boolean | string);
        // Every window's place and size go too, the menu's own included: each goes back to where and
        // as big as its own layout makes it.
        resetWindows();
        this.showPage('interface');
      });
    } else if (page === 'emotes') {
      const src = this.emotes;
      if (!src) {
        body.innerHTML = '<h2>Emotes</h2><p class="menu-hint">No character is up yet.</p>';
        return;
      }
      const choices = src.choices();
      const slots = src.slots();
      body.innerHTML = `<h2>Emotes</h2><p class="menu-hint">Hold <b>${keyName(this.input.bindings.emoteWheel[0] ?? '')}</b> for the wheel and move the mouse to a slot; slots 1 to 4 also play on their own keys (the arrows). ${choices.length} emotes and dances in the rig.</p>${slots
        .map((clip, i) => `<div class="knob"><div class="knob-label">Slot ${i + 1}<small>${i < 4 ? `also ${keyName(this.input.bindings[`emote${i + 1}` as Action][0] ?? '')}` : 'wheel only'}</small></div><div class="knob-control"><select data-slot="${i}"><option value="">— empty —</option>${choices.map((c) => `<option value="${c.clip}"${c.clip === clip ? ' selected' : ''}>${c.label}</option>`).join('')}</select></div></div>`)
        .join('')}`;
      for (const sel of body.querySelectorAll<HTMLSelectElement>('select[data-slot]')) sel.addEventListener('change', () => src.set(Number(sel.dataset.slot), sel.value || null));
    } else {
      // Its sections under sub-tabs, the Volumetrics ones folding, and a find over every row (`graphicsPage.ts`); the rows
      // are the page's own, so drawn again from the console it stands on the same sub-tab, find and folds. A find being
      // typed keeps the keyboard across a redraw.
      const typing = (document.activeElement as HTMLElement | null)?.classList?.contains('gfx-find') ?? false;
      body.innerHTML = `<h2>Graphics</h2>${graphicsMarkup(GRAPHICS, (k) => this.knobRows(k), this.gfx)}<div class="menu-actions"><button class="reset-gfx">Reset graphics to defaults</button></div>`;
      this.wireKnobs(body);
      wireGraphics(body, this.gfx, { scroller: body, sound: (a) => this.onUiSound(a) });
      if (typing) {
        const find = body.querySelector<HTMLInputElement>('.gfx-find');
        find?.focus();
        find?.setSelectionRange(find.value.length, find.value.length);
      }
      body.querySelector('.reset-gfx')!.addEventListener('click', () => {
        // The quality slider is a reading of other rows and has no setting of its own: the rows it reads are reset as rows.
        for (const g of GRAPHICS) for (const k of g.knobs) if (!k.slider) this.setValue(k.key, DEFAULT_SETTINGS[k.key]);
        // Where they now stand at one quality whole, what follows the quality goes with them.
        const tier = tierOf(this.settings, screenScale());
        if (tier !== 'custom') this.onTier?.(tier);
        this.showPage('graphics');
      });
    }
    this.drawTools();
  }

  /** The key on the page, ready to be selected and copied by hand. Nothing is shown until it is asked for. */
  private showKey(body: HTMLElement, key: string): void {
    const row = body.querySelector<HTMLElement>('.key-out-row');
    const out = body.querySelector<HTMLInputElement>('.key-out');
    if (!row || !out) return;
    out.value = key;
    row.classList.remove('hidden');
    out.focus();
    out.select();
  }

  private knobRows(knobs: readonly Knob[]): string {
    return knobs
      .map((k) => {
        // A row that follows the quality shows the quality's number until it is moved (`ownRows.ts`).
        const v = k.own ? ownNow(this.settings, k.key as OwnKey) : this.settings[k.key];
        let control: string;
        if (k.kind === 'preset' && k.slider) {
          // A slider of the sets in order (the quality tiers): its thumb at the set the settings hold, or under Custom at the one
          // they hold most of, its readout the set's words or Custom. Worked out from the settings each time the page is drawn.
          const now = k.presetOf ? k.presetOf(this.settings) : '';
          const sets = k.presets ?? [];
          const at = sets.findIndex((p) => p.name === now);
          const thumb = at >= 0 ? at : Math.max(0, sets.findIndex((p) => p.name === tierNearest(this.settings, screenScale())));
          control = `<input type="range" data-tier="${k.key}" min="0" max="${Math.max(0, sets.length - 1)}" step="1" value="${thumb}" /><span class="value">${at >= 0 ? sets[at].label : (k.otherLabel ?? 'Custom')}</span>`;
        } else if (k.kind === 'preset') {
          // Worked out from the settings each time the page is drawn; a name that is none of the sets reads as its own word.
          const now = k.presetOf ? k.presetOf(this.settings) : '';
          const sets = k.presets ?? [];
          const other = sets.some((p) => p.name === now) ? '' : `<option value="" selected>${k.otherLabel ?? 'Custom'}</option>`;
          control = `<select data-preset="${k.key}">${other}${sets.map((p) => `<option value="${p.name}"${p.name === now ? ' selected' : ''}>${p.label}</option>`).join('')}</select>`;
        } else if (k.kind === 'toggle') control = `<label class="switch"><input type="checkbox" data-key="${k.key}"${v ? ' checked' : ''} /><span></span></label>`;
        else if (k.kind === 'select') control = `<select data-key="${k.key}">${k.options!.map((o) => `<option value="${o.value}"${o.value === v ? ' selected' : ''}>${o.label}</option>`).join('')}</select>`;
        else if (k.kind === 'choice') {
          // A choice whose words carry a group (the Colours switch's themes) lists each run of one group under its heading.
          const opt = (o: { value: string; label: string }) => `<option value="${o.value}"${o.value === v ? ' selected' : ''}>${o.label}</option>`;
          let rows = '';
          for (let i = 0; i < k.choices!.length; ) {
            const g = k.choices![i].group;
            let j = i;
            while (j < k.choices!.length && k.choices![j].group === g) j++;
            const run = k.choices!.slice(i, j).map(opt).join('');
            rows += g ? `<optgroup label="${g}">${run}</optgroup>` : run;
            i = j;
          }
          control = `<select data-key="${k.key}">${rows}</select>`;
        }
        else control = `<input type="range" data-key="${k.key}" min="${k.min}" max="${k.maxOf ? k.maxOf(this.settings) : k.max}" step="${k.step}" value="${v}" /><span class="value">${k.format ? k.format(v as number) : String(v)}</span>`;
        if (k.own) control += ownControls(k, this.settings);
        // What this knob waits on: it is greyed, and says so, while any of them is off.
        const off = k.requires?.filter((key) => !this.settings[key]) ?? [];
        const labels = off.map((key) => this.labelOf(key));
        // Its first sentence, the rest a click away; what it waits on is always said.
        const words = shortHint(k.hint);
        let hint = labels.length ? `${words} (off while ${labels.join(' and ')} ${labels.length > 1 ? 'are' : 'is'} off)` : words;
        // The game's own word on this knob now (the volumetrics master's "from the next arrival"), and a greying of its own.
        // A slider of sets asks the game only whether its row stands (the quality tiers' on WebGL, which it does not).
        const state = k.kind === 'preset' ? (k.slider && this.knobState(k.key)?.hide ? { hide: true } : null) : this.knobState(k.key);
        if (state?.hide) return '';
        for (const note of k.own ? [ownIdleNote(k), ownHeldNote(k)] : []) if (note) hint = `${hint} <b>${note}</b>`;
        if (state?.note) hint = `${hint} <b>${state.note}</b>`;
        if (state?.off) hint = `${hint} (${state.off})`;
        const grey = labels.length > 0 || !!state?.off;
        return `<div class="knob${grey ? ' disabled' : ''}"><div class="knob-label">${k.label}<small>${hint}</small></div><div class="knob-control${k.own ? ' own' : ''}">${control}</div></div>`;
      })
      .join('');
  }

  /** The name a key is shown under, for the "off while X is off" note. */
  private labelOf(key: keyof Settings): string {
    for (const g of [...GRAPHICS, ...SOUND, ...INTERFACE, ...GAMEPLAY]) for (const k of g.knobs) if (k.key === key) return k.label;
    return String(key);
  }

  private wireKnobs(body: HTMLElement): void {
    const all = [...CONTROLS, ...GRAPHICS.flatMap((g) => g.knobs), ...SOUND.flatMap((g) => g.knobs), ...INTERFACE.flatMap((g) => g.knobs), ...GAMEPLAY.flatMap((g) => g.knobs)];
    for (const el of body.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-key]')) {
      // A row's own knob, never a preset sharing its key (the quality slider stands on the Smoothing row's key).
      const knob = all.find((k) => k.key === el.dataset.key && k.kind !== 'preset')!;
      const on = () => {
        const checked = knob.kind === 'toggle' && (el as HTMLInputElement).checked;
        // A switch that follows the quality is a number, since it has a third state: 1 on, 0 off, and the quality's.
        const value = knob.kind === 'toggle' ? (knob.own ? Number(checked) : checked) : knob.kind === 'choice' ? el.value : Number(el.value);
        this.setValue(knob.key, value);
        const out = el.closest('.knob-control')?.querySelector<HTMLElement>('.value');
        if (out && typeof value === 'number') out.textContent = knob.format ? knob.format(value) : String(value);
        // One that followed the quality is the player's from here, and its button gives it back.
        const back = knob.own ? el.closest('.knob-control')?.querySelector<HTMLButtonElement>('.knob-own') : null;
        if (back) {
          back.disabled = false;
          back.textContent = ownWords(knob, this.settings);
          for (const q of el.closest('.knob-control')!.querySelectorAll<HTMLButtonElement>('.knob-quick')) q.classList.toggle('on', Number(q.dataset.to) === value);
        }
        // A switch other knobs wait on: draw the page again so they grey or come back. Ranges
        // never do this, so a drag is never interrupted.
        if ((knob.kind === 'toggle' && all.some((k) => k.requires?.includes(knob.key))) || knob.redraws) this.showPage(this.page);
      };
      el.addEventListener(knob.kind === 'range' ? 'input' : 'change', on);
      // A slider's own tick, from the game's own table. It is on `change`, not `input`: `input`
      // fires for every pixel of a drag, and the row is the one the game used for a single step.
      if (knob.kind === 'range') el.addEventListener('change', () => this.onUiSound('increment'));
    }
    // Beside a row that follows the quality: a number a press away, and the press that gives the quality's back.
    for (const b of body.querySelectorAll<HTMLButtonElement>('button[data-quick], button[data-own]')) {
      b.addEventListener('click', () => {
        const key = (b.dataset.quick ?? b.dataset.own) as OwnKey;
        this.setValue(key, b.dataset.quick ? Number(b.dataset.to) : FROM_QUALITY);
        this.onUiSound('select');
        this.showPage(this.page);
      });
    }
    // A preset row: each value of the set chosen goes through the page's own setter, as if every knob were moved by
    // hand, and the page is drawn again so every knob and the row's own reading show what now stands.
    for (const el of body.querySelectorAll<HTMLSelectElement>('select[data-preset]')) {
      const knob = all.find((k) => k.kind === 'preset' && k.key === el.dataset.preset);
      if (!knob) continue;
      el.addEventListener('change', () => {
        const set = knob.presets?.find((p) => p.name === el.value);
        if (!set) return;
        for (const [key, value] of Object.entries(set.values)) {
          if (value !== undefined && this.settings[key as keyof Settings] !== value) this.setValue(key as keyof Settings, value);
        }
        this.onUiSound('select');
        this.showPage(this.page);
      });
    }
    // The quality slider (the GPU port's pass 1, wave 6): the tier under the thumb handed to the game whole, which writes and
    // applies it behind its notice, and the page drawn again so every row and the slider's reading show what now stands. A
    // click on the thumb where it stands under Custom takes that tier too, since a range moved nowhere sends no change.
    for (const el of body.querySelectorAll<HTMLInputElement>('input[data-tier]')) {
      const knob = all.find((k) => k.kind === 'preset' && k.slider && k.key === el.dataset.tier);
      if (!knob) continue;
      const take = () => {
        const tier = TIER_NAMES[Number(el.value)];
        if (!tier || (knob.presetOf && knob.presetOf(this.settings) === tier)) return;
        if (this.onTier) this.onTier(tier);
        else {
          for (const [key, value] of Object.entries(tierValues(tier, screenScale()))) {
            if (value !== undefined && this.settings[key as keyof Settings] !== value) this.setValue(key as keyof Settings, value);
          }
        }
        this.onUiSound('select');
        this.showPage(this.page);
      };
      // Its readout follows the thumb while it is dragged; the tier is taken where it is let go.
      el.addEventListener('input', () => {
        const out = el.parentElement?.querySelector<HTMLElement>('.value');
        const p = knob.presets?.[Number(el.value)];
        if (out && p) out.textContent = p.label;
      });
      el.addEventListener('change', take);
      el.addEventListener('click', take);
    }
  }

  private setValue(key: keyof Settings, value: number | boolean | string): void {
    (this.settings as unknown as Record<string, unknown>)[key] = value;
    saveSettings(this.settings);
    this.onSetting(key, value);
  }

  /** Every action's row under its group's heading. */
  private keyRows(): string {
    const row = (a: Action): string => {
      if (a === 'spawner' && !this.toolsHere()) return '';
      const codes = this.input.bindings[a];
      const cell = (slot: number) => `<button class="key${codes[slot] ? '' : ' empty'}" data-action="${a}" data-slot="${slot}">${keyName(codes[slot] ?? '')}</button>`;
      const changed = codes.join() !== DEFAULT_BINDINGS[a].join();
      const { name, more } = labelParts(actionLabel(a));
      return `<div class="key-row${changed ? ' changed' : ''}"><span class="key-label">${name}${more ? `<small>${more}</small>` : ''}</span>${cell(0)}${cell(1)}</div>`;
    };
    // Every action there is, but in a release the dev server's own (`DEV_ONLY_ACTIONS`), which nothing reads there.
    return keyGroups(controlsActions(import.meta.env.DEV))
      .map((g) => `<section class="key-group"><h4>${g.title}</h4><div class="keys">${g.actions.map(row).join('')}</div></section>`)
      .join('');
  }

  private wireKeys(body: HTMLElement): void {
    const find = body.querySelector<HTMLInputElement>('.key-find')!;
    find.addEventListener('input', () => {
      const want = find.value.trim().toLowerCase();
      for (const g of body.querySelectorAll<HTMLElement>('.key-group')) {
        let any = false;
        for (const row of g.querySelectorAll<HTMLElement>('.key-row')) {
          row.hidden = !!want && !(row.textContent ?? '').toLowerCase().includes(want);
          any ||= !row.hidden;
        }
        g.hidden = !any;
      }
    });
    for (const b of body.querySelectorAll<HTMLButtonElement>('button.key')) {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cancelCapture();
        this.capturing = { action: b.dataset.action as Action, slot: Number(b.dataset.slot), button: b };
        b.classList.add('capturing');
        b.textContent = 'press a key…';
      });
    }
  }

  private cancelCapture(): void {
    const c = this.capturing;
    if (!c) return;
    this.capturing = null;
    c.button.classList.remove('capturing');
    c.button.textContent = keyName(this.input.bindings[c.action][c.slot] ?? '');
  }

  private assign(code: string | null): void {
    const c = this.capturing;
    if (!c) return;
    this.capturing = null;
    const codes = [...this.input.bindings[c.action]];
    // Two slots on show: the primary and the secondary. Whatever else the default carried (a
    // third key) is kept behind them until the row is edited to two.
    const kept = [codes[0] ?? '', codes[1] ?? ''];
    kept[c.slot] = code ?? '';
    // A key already on another action moves here rather than doing two things, except where two defaults
    // share it on purpose; and Backspace on an action's last key takes the key off for good. The rules are
    // the bindings' own (`Input.assignKey`), so a reload gives back exactly what this leaves.
    this.input.assignKey(c.action, kept.filter(Boolean), code);
    // The key moved: the display's slot row and the action bar show the key you have bound, so they
    // are told once, here, rather than reading the bindings on the frame path.
    notifyBindingsChanged();
    this.showPage('controls');
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.capturing) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code === 'Escape') this.cancelCapture();
    else if (e.code === 'Backspace' || e.code === 'Delete') this.assign(null);
    else this.assign(e.code);
  }

  private onMouse(e: MouseEvent): void {
    if (!this.capturing) return;
    // The click that started the capture is over; any button after it is the choice.
    if (e.target === this.capturing.button) return;
    e.preventDefault();
    e.stopPropagation();
    this.assign(`Mouse${e.button}`);
  }
}
