/** Everything the player can do with a key or a mouse button. */
export type Action =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'jump'
  | 'crouch'
  | 'prone'
  | 'kneel'
  // The walk key, held: on foot, the slowest class of whatever the body is doing.
  | 'walk'
  // Faster: on foot the run, and the sprint on a second quick press; a ship's boost; the noclip and editor cameras' fast.
  | 'speedUp'
  | 'attack'
  | 'altAttack'
  | 'altFire'
  | 'block'
  | 'saberThrow'
  | 'saberToggle'
  | 'saberStyle'
  | 'mount'
  | 'ship'
  | 'switchClass'
  | 'map'
  // The hide key: everything drawn over the world taken off the screen and stopped writing, and back again. It took the
  // help panel's key and its place in the table when that panel went (the port's pass 1).
  | 'hideHud'
  | 'inventory'
  // The Skills window, which is a tab of the inventory too.
  | 'skills'
  // The datapad: what the character keeps, its rides, ships and deeds. Held, the ring that calls one of six (`tapHold`).
  | 'datapad'
  // The developer's tools: one strip of windows that give anything away, and the class swap.
  | 'spawner'
  | 'freeLook'
  | 'target'
  // At the controls of a ship whose guns turn: round the seats, from the controls to each gun and back (`src/space/gunSeats.ts`).
  | 'gunSeat'
  | 'noclip'
  | 'noclipFaster'
  | 'noclipSlower'
  // Noclip's down, held. X alone and never Ctrl: flying forward and down held W with it, and Ctrl+W closes the tab.
  | 'noclipDown'
  | 'flashlight'
  // The grappling hook: fire and let go, the two held reels, the boost off the line, the haul. The four
  // after the first borrow walk's, crouch's, jump's and the torch's keys, which mean nothing on the rope.
  | 'grappleFire'
  | 'reelIn'
  | 'reelOut'
  | 'grappleBoost'
  | 'grappleHaul'
  | 'fastForward'
  | 'slot1'
  | 'slot2'
  | 'slot3'
  | 'slot4'
  | 'slot5'
  | 'slot6'
  | 'emoteWheel'
  | 'emote1'
  | 'emote2'
  | 'emote3'
  | 'emote4'
  | 'brake'
  | 'rollLeft'
  | 'rollRight'
  // A ship whose wings open: the pilot opens and closes them.
  | 'wings'
  // A vehicle spawned as a speeder bike: traversal (today's bike) and racing mode, and back.
  | 'raceMode'
  // A pod or a racing bike: held, the worst engine part is mended (at a cost in speed).
  | 'repair'
  // A building or a prop in hand: held, the mouse turns it (`placeTurn`) or raises and lowers it
  // (`placeLift`). Keys of their own rather than the strafe keys, so the player can walk while placing.
  | 'placeTurn'
  | 'placeLift'
  // A prop of yours standing near: pick it back up.
  | 'takeProp'
  // A prop in hand that was picked back up: throw it away rather than put it back.
  | 'putAway'
  // The dev server's placement editor, with something in hand: where it is kept when it is put down (yours,
  // the story's dressing, the world edits). Read only on the dev server, and never shown in a release.
  | 'placeLayer'
  // The dev server's track editor, while a track is being laid: a gate dropped where the vehicle is, facing its travel.
  // Read only on the dev server, and never shown in a release.
  | 'trackGate'
  // The debug menu: every `__debug` helper, run from a window.
  | 'debugMenu'
  // The map open on its Waypoints tab: every waypoint the character keeps, to mark, track, rename, colour and take away.
  | 'waypoints'
  // The journal: the jobs, what the character witnessed, the documents to read and the ISB's file.
  | 'journal'
  // The map open on its Group tab: who is with you, and the asking. Only while a server holds a group.
  | 'group'
  // What another player asks of you (into a group, on a trip, to trade), answered while the question stands. Read then alone.
  | 'answerYes'
  | 'answerNo'
  // The world editor, on the dev server alone (`src/editor/`): on and off, the free camera's up and down, the cursor
  // freed and taken back (Fly and Point), the library's find box, the body's return point set at the aim, and the world
  // held still. Read only while the editor is on (all but `editor` itself), and never shown in a release.
  | 'editor'
  | 'editorUp'
  | 'editorDown'
  | 'editorPoint'
  | 'editorSearch'
  | 'editorBody'
  | 'editorHold'
  // The world editor's editing (its second wave): C held scales the selection, V held snaps a moving selection flush to its
  // neighbour, the arrows and Page Up and Down nudge it, the brackets step the grid (with Shift the angle), the backslash
  // turns snapping off and on, End drops it to the ground (Shift: to the surface's lean too), Home looks at it, the nine
  // digits take the hotbar's things in hand (Shift: set a slot), G hides every mark to judge the place, H shows the keys.
  | 'editorScale'
  | 'editorNeighbour'
  | 'editorNudgeFwd'
  | 'editorNudgeBack'
  | 'editorNudgeLeft'
  | 'editorNudgeRight'
  | 'editorNudgeUp'
  | 'editorNudgeDown'
  | 'editorGridDown'
  | 'editorGridUp'
  | 'editorSnap'
  | 'editorGround'
  | 'editorFocus'
  | 'editorHot1'
  | 'editorHot2'
  | 'editorHot3'
  | 'editorHot4'
  | 'editorHot5'
  | 'editorHot6'
  | 'editorHot7'
  | 'editorHot8'
  | 'editorHot9'
  | 'editorGameView'
  | 'editorKeys'
  // The world editor's scatter brush (its third wave): B arms it with the library's chosen entries, and disarms it.
  | 'editorBrush'
  // Map-maker II's sculpt brush (its first wave): K arms it, and disarms it.
  | 'editorSculpt'
  // Map-maker II's paint brush (its second wave): U arms it, and disarms it.
  | 'editorPaint'
  // Map-maker II's water tool (its fifth wave): Z arms it, and disarms it.
  | 'editorWater'
  // Map-maker II's places tool (its eighth wave): P arms it, and disarms it.
  | 'editorPlaces'
  // The race drawer's Course tool (its first wave): ' arms it, and disarms it.
  | 'editorCourse'
  // Map-maker II's lights tool (its wave of the rooms' lights): ; arms it, and disarms it.
  | 'editorLights';

/**
 * Default bindings, as KeyboardEvent codes and `Mouse<button>`. Crouch has X beside Ctrl
 * because on a Mac Ctrl with a click is a right click, which breaks the crouched attacks.
 */
export const DEFAULT_BINDINGS: Record<Action, string[]> = {
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['Space'],
  crouch: ['ControlLeft', 'ControlRight', 'KeyX'],
  prone: ['KeyZ'],
  kneel: ['KeyV'],
  // The walk left Shift for the speed classes (src/anim/): Shift speeds up, and the walk is a key of its own, held,
  // which forces the slowest class. Alt, the owner's choice ("alt to walk when not driving"): it shares its keys with
  // the free look on purpose, since the walk is read only on foot on the ground and the free look only riding, driving,
  // piloting and adrift, where nobody walks.
  walk: ['AltLeft', 'AltRight'],
  speedUp: ['ShiftLeft', 'ShiftRight'],
  attack: ['Mouse0'],
  altAttack: ['Mouse2'],
  // A gun's other trigger (the charge, the rapid trigger, the mines, the homing rocket); Q on the ground, the brake adrift.
  altFire: ['Mouse1', 'KeyQ'],
  block: ['Mouse2'],
  saberThrow: ['KeyR'],
  saberToggle: ['KeyL'],
  saberStyle: ['KeyK'],
  mount: ['KeyE'],
  ship: ['KeyP'],
  // The developer's, with no key of its own: taking a weapon in hand swaps the class already, and the developer's tools have a
  // button for it. Whoever had put it on a key of their own keeps it there.
  switchClass: [],
  map: ['KeyM'],
  // H, the owner's choice: the help panel's key until that panel went. While the world editor is on H is its key list
  // (`editorKeys`) and this is not read at all. A choice a player kept for the old `help` names nothing now and is
  // dropped on load (`chosenBindings`), as the four old placing keys were.
  hideHud: ['KeyH'],
  inventory: ['KeyI'],
  skills: ['KeyC'],
  datapad: ['KeyB'],
  // F8, which no game key reads. The name is the old spawner's, so whoever had moved the garage and the people to a key of their
  // own has them, and the rest of the tools, on that key still; B and C are new names, which no old choice speaks of.
  spawner: ['F8'],
  freeLook: ['AltLeft', 'AltRight'],
  target: ['Tab'],
  // On the emote wheel's key and shared with it on purpose: at the controls of a ship with guns to sit at, and at one of them,
  // the key is the seats' and the wheel does not open; everywhere else there is no seat to go to and it is the wheel's.
  gunSeat: ['KeyG'],
  noclip: ['KeyN'],
  noclipFaster: ['Equal', 'NumpadAdd'],
  noclipSlower: ['Minus', 'NumpadSubtract'],
  // Shares X with the crouch and the reel-out on purpose: read only while noclip flies, when neither of those is.
  noclipDown: ['KeyX'],
  flashlight: ['KeyF'],
  // The grappling hook. Fire is the side button nearest the thumb ("Mouse 4", the browser's button 3), the
  // owner's choice; the other four share their keys with the speed-up, crouch, jump and the torch on purpose, as the
  // placing keys borrow R and F, and are read only while the hook is out, when those four are muted. Reel-out
  // is X alone and never Ctrl: pumping holds W with it, and Ctrl+W closes the tab past anything a page can do.
  grappleFire: ['Mouse3'],
  reelIn: ['ShiftLeft', 'ShiftRight'],
  reelOut: ['KeyX'],
  grappleBoost: ['Space'],
  grappleHaul: ['KeyF'],
  fastForward: ['KeyT'],
  slot1: ['Digit1'],
  slot2: ['Digit2'],
  slot3: ['Digit3'],
  slot4: ['Digit4'],
  slot5: ['Digit5'],
  slot6: ['Digit6'],
  emoteWheel: ['KeyG'],
  emote1: ['ArrowUp'],
  emote2: ['ArrowRight'],
  emote3: ['ArrowDown'],
  emote4: ['ArrowLeft'],
  // Adrift in space on foot: the brake kills the drift, and the posture keys roll the body instead (there is no ground to lie on).
  brake: ['KeyQ'],
  rollLeft: ['KeyZ'],
  rollRight: ['KeyV'],
  wings: ['KeyU'],
  // A speeder bike's racing mode, on the wings' key and shared with it on purpose: the wings are read only for a ship
  // with wings and this only for a vehicle spawned as a bike, so the two never answer one press. Rebinding either
  // leaves the other on U (`takesKeyFrom`).
  raceMode: ['KeyU'],
  // Mending a race-driven hull's engines, held, on the saber throw's key and the placing hand's turn, shared with both on
  // purpose: the throw is read only on foot (nothing on-foot runs while mounted), the turn only with something in hand,
  // and this only mounted on a racing hull with the hand empty, so the three never answer one press. Rebinding any one
  // leaves the others on R (`takesKeyFrom`).
  repair: ['KeyR'],
  // A building or a prop in hand: R held turns it and F held raises and lowers it, with the mouse. R is
  // the saber throw's and F the torch's, borrowed rather than spent: the throw is muted with the rest of
  // the fight while something is in hand (`FIGHT_ACTIONS`), and the torch is not read at all while
  // placing. Both can be rebound from the Controls page like anything else. (They were four step keys,
  // Q, E, R and F; a choice kept for one of those four names nothing now and is dropped on load.)
  placeTurn: ['KeyR'],
  placeLift: ['KeyF'],
  // Picking one of your own props back up. It is a key of its own rather than the use key, which is
  // already the doorway, the lift, the shuttle and the mount and would have to lose to all four. It is O,
  // which the ultra cruise reads as a key of its own at a ship's controls only, where the pick-up does
  // not answer: the two never answer one press. (It was J until the journal took J.)
  takeProp: ['KeyO'],
  // Throwing a prop in hand away. The pick-up key does the same while one is in hand; Delete is the
  // key anybody reaches for to get rid of something, and nothing else in the game uses it.
  putAway: ['Delete'],
  // The placement editor's destination, on the dev server alone: L, borrowed from the saber's on and off
  // rather than spent, as the placing keys borrow R and F. The saber's key is not read while something is
  // in hand, and this one is read only then, so the two never answer one press.
  placeLayer: ['KeyL'],
  // A track's gate dropped where the vehicle is, on the dev server alone while a track is being laid: the numeric pad's
  // nought, which nothing else in the game reads, so it is spent rather than borrowed.
  trackGate: ['Numpad0'],
  // The debug menu, on the key a console has always had in a game (Jedi Academy's own is there): the
  // one left of 1, which nothing else in this game uses. It types a character into a box, so inside
  // the menu's own boxes it is Escape that shuts it.
  debugMenu: ['Backquote'],
  // The map open on its Waypoints tab, on Y, as the story's design has it; pressed with that tab showing it
  // shuts the map.
  waypoints: ['KeyY'],
  // The journal, on J, where the owner asked for it. The engine cut reads J as a key of its own, and only
  // at a ship's controls, where the journal does not open: the two never answer one press.
  journal: ['KeyJ'],
  // The map open on its Group tab, on the full stop, which the group's panel held as a raw key of its own
  // before the roster became a tab of the map; now it is a binding like any other and shows on the
  // Controls page. With no server holding a group it does nothing at all.
  group: ['Period'],
  // Another player's question, on Y and N: borrowed from the waypoints and noclip rather than spent, and only while a question
  // stands, when the press is the question's and neither of those hears it (`App.stepAsks`).
  answerYes: ['KeyY'],
  answerNo: ['KeyN'],
  // The world editor's keys (the dev server's alone). F2 takes a key nothing reads (SOE's own free camera was
  // Ctrl+Shift+F9 and its free chase camera F2). Up and down borrow E and Space (the mount, the jump and the grapple's
  // boost) and Q and X (the other trigger, the brake, the crouch, the reel-out and noclip's down), every one of which the
  // editor mutes while it is on (`EDITOR_MUTES`); down is **never** Ctrl, since W held with Ctrl closes the tab. Tab is
  // the target's (muted), the slash, N's noclip (muted) and Pause are free or muted the same way.
  editor: ['F2'],
  editorUp: ['KeyE', 'Space'],
  editorDown: ['KeyQ', 'KeyX'],
  editorPoint: ['Tab'],
  editorSearch: ['Slash'],
  editorBody: ['KeyN'],
  editorHold: ['Pause'],
  // The editor's editing keys: C the Skills window's, V the kneel's and the roll's, the arrows the four emotes', 1 to 6 the
  // ability slots' and G and H the emote wheel's and the hide key's (every one of which the editor mutes while it is on), and
  // Page Up, Page Down, the brackets, the backslash, End, Home and 7 to 9, which nothing else reads. None holds Ctrl.
  editorScale: ['KeyC'],
  editorNeighbour: ['KeyV'],
  editorNudgeFwd: ['ArrowUp'],
  editorNudgeBack: ['ArrowDown'],
  editorNudgeLeft: ['ArrowLeft'],
  editorNudgeRight: ['ArrowRight'],
  editorNudgeUp: ['PageUp'],
  editorNudgeDown: ['PageDown'],
  editorGridDown: ['BracketLeft'],
  editorGridUp: ['BracketRight'],
  editorSnap: ['Backslash'],
  editorGround: ['End'],
  editorFocus: ['Home'],
  editorHot1: ['Digit1'],
  editorHot2: ['Digit2'],
  editorHot3: ['Digit3'],
  editorHot4: ['Digit4'],
  editorHot5: ['Digit5'],
  editorHot6: ['Digit6'],
  editorHot7: ['Digit7'],
  editorHot8: ['Digit8'],
  editorHot9: ['Digit9'],
  editorGameView: ['KeyG'],
  editorKeys: ['KeyH'],
  // B, the datapad's (not read while the editor is on): the brush armed and let go.
  editorBrush: ['KeyB'],
  // K, the saber style's (muted while the editor is on): the sculpt brush armed and let go (Map-maker II).
  editorSculpt: ['KeyK'],
  // U, the wings' and racing mode's (both muted while the editor is on): the paint brush armed and let go (Map-maker II).
  editorPaint: ['KeyU'],
  // Z, the prone's and the roll's (both muted while the editor is on): the water tool armed and let go (Map-maker II's fifth
  // wave). Ctrl+Z stays the editor's undo, a chord read only while Ctrl is held, when every action is muted.
  editorWater: ['KeyZ'],
  // P, the ship menu's (muted while the editor is on): the places tool armed and let go (Map-maker II's eighth wave).
  editorPlaces: ['KeyP'],
  // ;, no default of anybody's: the lights tool armed and let go (Map-maker II's wave of the rooms' lights).
  editorLights: ['Semicolon'],
  // ', no default of anybody's: the Course tool armed and let go (the race drawer's first wave).
  editorCourse: ['Quote'],
};
const STORAGE_KEY = 'swg3js.bindings';

/**
 * Actions only the dev server's tools read: kept in the table so a binding of one reads and keeps like any
 * other, and left off the Controls page of a release (`controlsActions`), where nothing reads them.
 */
export const DEV_ONLY_ACTIONS: ReadonlySet<Action> = new Set<Action>([
  'placeLayer',
  'trackGate',
  'editor',
  'editorUp',
  'editorDown',
  'editorPoint',
  'editorSearch',
  'editorBody',
  'editorHold',
  'editorScale',
  'editorNeighbour',
  'editorNudgeFwd',
  'editorNudgeBack',
  'editorNudgeLeft',
  'editorNudgeRight',
  'editorNudgeUp',
  'editorNudgeDown',
  'editorGridDown',
  'editorGridUp',
  'editorSnap',
  'editorGround',
  'editorFocus',
  'editorHot1',
  'editorHot2',
  'editorHot3',
  'editorHot4',
  'editorHot5',
  'editorHot6',
  'editorHot7',
  'editorHot8',
  'editorHot9',
  'editorGameView',
  'editorKeys',
  'editorBrush',
  'editorSculpt',
  'editorPaint',
  'editorWater',
  'editorPlaces',
  'editorCourse',
  'editorLights',
]);

/** The actions the Controls page lists: every one on the dev server, and in a release all but the dev server's own. */
export function controlsActions(dev: boolean): Action[] {
  return (Object.keys(DEFAULT_BINDINGS) as Action[]).filter((a) => dev || !DEV_ONLY_ACTIONS.has(a));
}

/**
 * Everything that fights: the click and the other triggers, the block, the saber's throw and its style,
 * and the six ability keys both kits read (`SLOT_ACTIONS`). While a building or a prop is in hand these
 * are muted for the whole frame after the placing keys are read (`Input.mute`), so the click that puts
 * a thing down does not also fire or swing, a held R turns it without throwing a lit saber, and 1 with
 * a crate in hand uses no power; and when the hand empties, any of them still held stays muted until
 * its key is let go (`Input.muteUntilUp`). A test holds this to the kits' own slot list, with the grapple's
 * fire the one named exception: it is no kit's, and the placing hand mutes it as it mutes a shot.
 */
export const FIGHT_ACTIONS: readonly Action[] = ['attack', 'altAttack', 'altFire', 'block', 'saberThrow', 'saberStyle', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6', 'grappleFire'];

/** What a body hears whose hands are a ship's (`Player.atControls`): no key held and none pressed. Only what a body's own frame reads is answered. */
export const NO_KEYS = { held: () => false, pressedAction: () => false } as unknown as Input;

/** The four actions that move: the keys a Ctrl held with is cancelled while the pointer is locked. */
const MOVE_ACTIONS: readonly Action[] = ['forward', 'back', 'left', 'right'];

/**
 * Whether a key going down is kept from the browser for being Ctrl with a move key, while the pointer is
 * locked: Ctrl+S, Ctrl+D and Ctrl+A would otherwise save the page, bookmark it or select everything in the
 * middle of a crouch-walk and break the lock. Narrow on purpose: nothing else with Ctrl is touched, so the
 * developer's tools still open, and Ctrl+W, which no page can stop, is the browser's whatever this says.
 *
 * And any key at all with Alt held, while the pointer is locked: Alt is the walk on foot and the free look on
 * anything ridden, held down with every other key of the game, and the browser's own Alt shortcuts would take a
 * walk's strafe for the address bar (Alt+D), its use key for the browser's menu (Alt+E, Alt+F) and an emote's
 * arrow for a page back. With the cursor free (a panel, the map) Alt's shortcuts are the browser's as ever.
 */
export function cancelsKey(code: string, ctrl: boolean, locked: boolean, bindings: Readonly<Record<string, readonly string[]>>, alt = false): boolean {
  if (!locked) return false;
  if (alt) return true;
  if (!ctrl) return false;
  for (const a of MOVE_ACTIONS) if (bindings[a]?.includes(code)) return true;
  return false;
}

/** The mouse's side buttons (back and forward): their release would send the tab back or forward a page. */
export const SIDE_BUTTONS: readonly number[] = [3, 4];

/**
 * What a player chose, out of what was saved or asked for: every entry that is an action with a list of key
 * names (an empty list included, a key taken off an action on purpose) and that is not simply that action's
 * own default. Anything else is ignored, entry by entry. A choice that is the default is no choice at all:
 * that action goes on following the defaults, so a later move of the defaults reaches it.
 */
export function chosenBindings(saved: unknown): Partial<Record<Action, string[]>> {
  const out: Partial<Record<Action, string[]>> = {};
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return out;
  for (const [a, codes] of Object.entries(saved as Record<string, unknown>)) {
    if (!Object.hasOwn(DEFAULT_BINDINGS, a) || !Array.isArray(codes) || !codes.every((c) => typeof c === 'string' && c.length > 0)) continue;
    const list = codes.map(String);
    if (list.join() === DEFAULT_BINDINGS[a as Action].join()) continue;
    out[a as Action] = list;
  }
  return out;
}

/**
 * The bindings a player's choices make, laid over the defaults. What was chosen stands, an empty list
 * included. An action nobody chose follows the defaults, except that it loses any of its default keys that
 * a chosen binding of another action holds and that action's own default does not: a key somebody chose
 * always wins over a default that later moved onto it, so one press never answers twice. Such an action may
 * be left with no key at all, and the Controls page shows it blank; it is not a choice and is never kept as
 * one, so it has its key back the moment nobody's choice holds it. Keys two defaults share on purpose (the
 * placing keys borrow R and F, right mouse is both the other attack and the block, Alt both the walk and the free look) are left as
 * they are, because the chosen action held that key by default too.
 *
 * `saved` is read through `chosenBindings`, so anything in it that is not an action with a list of key
 * names is ignored.
 */
export function loadedBindings(saved: unknown): Record<Action, string[]> {
  const chosen = chosenBindings(saved);
  const out = {} as Record<Action, string[]>;
  for (const a of Object.keys(DEFAULT_BINDINGS) as Action[]) out[a] = [...(chosen[a] ?? DEFAULT_BINDINGS[a])];
  // The keys somebody chose that their action did not have by default.
  const taken = new Set<string>();
  for (const a of Object.keys(chosen) as Action[]) for (const code of out[a]) if (!DEFAULT_BINDINGS[a].includes(code)) taken.add(code);
  if (taken.size) {
    for (const a of Object.keys(DEFAULT_BINDINGS) as Action[]) {
      if (Object.hasOwn(chosen, a)) continue;
      out[a] = out[a].filter((code) => !taken.has(code));
    }
  }
  return out;
}

/**
 * What is kept in storage: the player's own choices and nothing else -- never an action the rule in
 * `loadedBindings` emptied, which written down would read back as a choice of no key and never have its
 * default again. Handed the whole table of bindings it keeps every action that is not on its default,
 * which is only right where no rule has emptied anything.
 */
export function bindingsToKeep(chosen: Readonly<Partial<Record<Action, readonly string[]>>>): Partial<Record<Action, string[]>> {
  const out: Partial<Record<Action, string[]>> = {};
  for (const a of Object.keys(DEFAULT_BINDINGS) as Action[]) {
    const codes = chosen[a];
    if (codes && codes.join() !== DEFAULT_BINDINGS[a].join()) out[a] = [...codes];
  }
  return out;
}

/**
 * Whether taking `code` for `action` must take it off `other` as well. Not when both have it by default:
 * those two share it on purpose and are never pressed in the same place (the alt attack and the block on
 * right mouse, the placing keys on R and F, the editor's destination on the saber's L), so a key put back
 * on its own default stays shared with the other default that has it.
 */
export function takesKeyFrom(action: Action, other: Action, code: string): boolean {
  if (other === action) return false;
  return !(DEFAULT_BINDINGS[action].includes(code) && DEFAULT_BINDINGS[other].includes(code));
}

/** Whether the keyboard is an element's to type into: the game hears no key of it then. */
export function typesInto(el: unknown): boolean {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

/** No lock asked for, and how long one the browser has not answered counts as on its way, in milliseconds (ours). */
const NO_ASK = -1e9;
const ASK_LASTS = 2000;

/** The fields nothing is typed into: what such a one does with the keyboard is moved or ticked by the keys `FIELD_MOVES` names. */
const NOT_TYPED = new Set(['range', 'checkbox', 'radio']);
const FIELD_MOVES = /^(Arrow|Page|Home|End|Space|Enter|Tab|Numpad)/;

/**
 * Whether the field that has the keyboard keeps this key from the game. One that is typed into keeps every key, and so does a list,
 * which goes to an entry by its letters. But a window of a strip says on its way out which key shuts it (`hangStrip` marks it with
 * `data-strip`), and that has to be true wherever in the window the last click was: so there a key that types nothing (F1 to F24)
 * is the game's, and over a slider or a tick box a letter is too. Nowhere else: the chat line must not open a window under itself.
 */
export function fieldKeeps(t: HTMLElement | null, code: string): boolean {
  if (!t || !typesInto(t)) return false;
  if (!t.closest('[data-strip]')) return true;
  if (/^F\d+$/.test(code)) return false;
  return !(t.tagName === 'INPUT' && NOT_TYPED.has((t as HTMLInputElement).type)) || FIELD_MOVES.test(code);
}

export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  /** Which codes each action listens to: the defaults with the player's choices over them (`loadedBindings`). */
  readonly bindings: Record<Action, string[]> = { ...DEFAULT_BINDINGS };
  /**
   * What the player chose, read from local storage and changed with `bind`: the only thing kept there. The
   * bindings are worked out from it again on every change, by the very rule a load uses, so what is pressed
   * now is what is pressed after a reload.
   */
  private chosen: Partial<Record<Action, string[]>> = {};
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  locked = false;
  /** Set to true by the UI while an overlay wants the keyboard. */
  captured = false;
  /**
   * The canvas the pointer is locked to. Written out rather than as a parameter property, so that a node
   * test can import this file: node strips the types and nothing else.
   */
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.loadBindings();
    window.addEventListener('keydown', (e) => {
      // Typing a name into a field: the field keeps the key, the game does not see it.
      if (fieldKeeps(e.target as HTMLElement | null, e.code)) return;
      if (['Space', 'Tab', 'KeyM', 'AltLeft', 'AltRight'].includes(e.code)) e.preventDefault();
      // Ctrl with a move key, or anything with Alt, while the pointer is locked: the browser's save, bookmark and
      // select-all kept out of a crouch-walk, and its Alt shortcuts out of a walk.
      if (cancelsKey(e.code, e.ctrlKey, this.locked, this.bindings, e.altKey)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.waiting.clear();
      this.escape(false);
    });
    // Escape, whoever the press is for: heard before anybody who keeps it to himself.
    window.addEventListener('keydown', (e) => void (e.code === 'Escape' && this.escape(true)), true);
    window.addEventListener('keyup', (e) => void (e.code === 'Escape' && this.escape(false)), true);
    // (Where its coming up was never heard, a press of the mouse has it up as well, so that a click on the world always asks.)
    window.addEventListener('mousedown', () => this.escape(false), true);
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    // The wheel zooms the view, unless a panel has the mouse: scrolling a menu is not a zoom.
    document.addEventListener('wheel', (e) => { if (!this.captured) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      const code = `Mouse${e.button}`;
      this.down.add(code);
      this.pressed.add(code);
    });
    document.addEventListener('mouseup', (e) => this.down.delete(`Mouse${e.button}`));
    // The side buttons (3 back, 4 forward): their release and their click send the tab back or forward a
    // page, in play and while one is being bound on the Controls page alike. Both are kept from the browser
    // in the capture phase on the window, always, whatever is bound and whether or not the pointer is locked.
    const sideGuard = (e: MouseEvent) => {
      if (e.button === 3 || e.button === 4) e.preventDefault();
    };
    window.addEventListener('mouseup', sideGuard, true);
    window.addEventListener('auxclick', sideGuard, true);
    document.addEventListener('pointerlockchange', (e) => this.lockChanged(e));
  }

  /**
   * Whether the last change took away a lock the game really held: the player's own Escape, or a click away to another window.
   * Neither a lock the game let go of itself nor a change that changed nothing is a loss.
   */
  lockLost = false;
  private wantLock = false;
  private lockRetry = 0;
  /** When the ask still out was made; `NO_ASK` with none out. */
  private askedAt = NO_ASK;
  /** The browser said no to the last ask, and it is being asked again now and then. */
  private refused = false;
  /** Escape is down, and an ask waits for it to come up: whatever the press shut asks at once, and a browser takes the key's next repeat as the way out of the lock it has just given. */
  private escaping = false;
  private waits = false;

  /** Whether an ask is out. One the browser never answers counts for `ASK_LASTS` at most, so that it cannot keep the next from being made. */
  private get asking(): boolean {
    return performance.now() - this.askedAt < ASK_LASTS;
  }

  /** Whether the mouse is on its way: asked for and not refused, so that nothing need tell the player that it is loose. */
  get coming(): boolean {
    return !this.refused && (this.asking || (this.waits && this.wantLock));
  }

  /**
   * Take the mouse. A browser refuses a lock asked for right after Escape released one (and
   * while the page is not the active document): the promise rejects rather than throwing, and
   * the ask is repeated a moment later while the game still wants it.
   *
   * One ask at a time: a click on the world with the chat line open asks twice, once as the line shuts and once for the click,
   * and a browser answers the second with a lock change while nothing is locked. And none while Escape is down (`escaping`): the
   * ask goes out as the key comes up.
   */
  requestLock(): void {
    this.wantLock = true;
    this.refused = false;
    this.ask();
  }

  private ask(): void {
    if (this.locked || this.asking) return;
    this.waits = this.escaping;
    if (this.waits) return;
    window.clearTimeout(this.lockRetry);
    if (!this.canvas.requestPointerLock) return;
    this.askedAt = performance.now();
    let p: unknown;
    try {
      p = this.canvas.requestPointerLock();
    } catch {
      this.askedAt = NO_ASK;
    }
    (p as Promise<void> | undefined)?.catch(() => {
      this.askedAt = NO_ASK;
      this.refused = true;
      this.lockRetry = window.setTimeout(() => {
        if (this.wantLock) this.ask();
      }, 1200);
    });
  }

  private escape(down: boolean): void {
    if (down === this.escaping) return;
    this.escaping = down;
    if (!down && this.waits && this.wantLock) this.ask();
  }

  /**
   * Let the mouse go. The game stops reading it here and now, so the browser's word of it, a moment later, is no loss; and a
   * lock still on its way is given back as it arrives (`lockChanged`), which is why this must be said whether or not one is held.
   */
  releaseLock(): void {
    this.wantLock = false;
    window.clearTimeout(this.lockRetry);
    if (!this.locked) return;
    this.locked = false;
    document.exitPointerLock();
  }

  private lockChanged(e: Event): void {
    const has = document.pointerLockElement === this.canvas;
    if (has) {
      this.askedAt = NO_ASK;
      this.refused = false;
      if (!this.wantLock) {
        // Asked for before something opened over the world, and here now that it has: given back at once. Nobody else hears of
        // it either, or the window it arrived under would take it for the player's click on the world and shut.
        this.lockLost = false;
        e.stopImmediatePropagation();
        document.exitPointerLock();
        return;
      }
    }
    this.lockLost = this.locked && !has;
    this.locked = has;
    if (!has) {
      this.down.clear();
      this.waiting.clear();
    }
  }

  /** Hold or release a key from script, for headless tests that cannot drive real key events at speed. */
  force(code: string, held: boolean): void {
    if (held) {
      if (!this.down.has(code)) this.pressed.add(code);
      this.down.add(code);
    } else this.down.delete(code);
  }

  /** A raw key held. Never muted: a mute is of an action (`mute`), and a raw read is nobody's action. */
  isDown(code: string): boolean {
    return !this.captured && this.down.has(code);
  }

  /** How many keys and buttons are held now, whatever they are bound to: the world editor's "nothing has come" for its automatic fold. */
  get keysDown(): number {
    return this.down.size;
  }

  /** A raw key pressed this frame. Never muted, for the same reason. */
  justPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  /** Whether any key bound to the action is held, and the action is not muted. */
  held(action: Action): boolean {
    if (this.captured || this.muted(action)) return false;
    for (const code of this.bindings[action]) if (this.down.has(code)) return true;
    return false;
  }

  /** Whether any key bound to the action was pressed this frame, and the action is not muted. */
  pressedAction(action: Action): boolean {
    if (this.muted(action)) return false;
    for (const code of this.bindings[action]) if (this.pressed.has(code)) return true;
    return false;
  }

  /** The actions whose key went down and may yet be a tap or a hold: when it did (ms; -1 once it has been a hold), and the frame it was last asked in. */
  private readonly waiting = new Map<Action, { since: number; asked: number }>();
  private frames = 0;
  /** The clock a hold is timed by (ms), handed in by a test. */
  clock: () => number = () => performance.now();

  /**
   * One key that answers both a tap and a hold, asked once a frame: 'hold' once when it has been down for `seconds`, 'tap' when it was
   * let go of before. A tap therefore answers as the key goes up. Where nothing is to be held for (`holds` false: a window is up, the
   * hands are full) the press itself is the tap, as any other key's is, and one going on is given up. Timed by the clock and not by
   * frames, so a slow frame makes no hold of a tap: a key that went down and up inside one is a tap. Held down as the page or the
   * pointer goes away, or through a frame that did not ask (a menu came up), it is neither; and so is a muted action.
   */
  tapHold(action: Action, seconds: number, holds = true): '' | 'tap' | 'hold' {
    const pressed = this.pressedAction(action);
    if (!holds || this.muted(action)) {
      this.waiting.delete(action);
      return pressed ? 'tap' : '';
    }
    // Nearly every frame ends here, before the clock is asked: a time handed back is a number made.
    if (!pressed && !this.waiting.has(action)) return '';
    const now = this.clock();
    if (pressed) this.waiting.set(action, { since: now, asked: this.frames });
    const w = this.waiting.get(action)!;
    if (this.frames - w.asked > 1) {
      this.waiting.delete(action);
      return '';
    }
    w.asked = this.frames;
    if (!this.anyDown(action)) {
      this.waiting.delete(action);
      return w.since < 0 ? '' : 'tap';
    }
    if (w.since < 0 || now - w.since < seconds * 1000) return '';
    w.since = -1;
    return 'hold';
  }

  /** Actions muted for the rest of this frame (`mute`), and those muted until every key bound to them is up (`muteUntilUp`). */
  private readonly mutedNow: Action[] = [];
  private readonly mutedTillUp: Action[] = [];

  /**
   * Mute these actions for the rest of this frame: `held` and `pressedAction` answer false for them
   * until `endFrame`. By **action**, not by key -- R is both the placing turn and the saber throw, and the
   * first must still read as held while the second is muted. A list rather than a spread, so a frame that
   * mutes the same list every time makes nothing.
   */
  mute(actions: readonly Action[]): void {
    for (let i = 0; i < actions.length; i++) if (!this.mutedNow.includes(actions[i])) this.mutedNow.push(actions[i]);
  }

  /**
   * Mute these actions until every key bound to each is up: a key still down when a hand lets go of
   * what it held cannot start a throw, a block or a power on the next frame. An action with no key down
   * at the end of this frame is let go of then.
   */
  muteUntilUp(actions: readonly Action[]): void {
    for (let i = 0; i < actions.length; i++) if (!this.mutedTillUp.includes(actions[i])) this.mutedTillUp.push(actions[i]);
  }

  /** Whether an action is muted just now, by either kind of mute. */
  muted(action: Action): boolean {
    return this.mutedNow.includes(action) || this.mutedTillUp.includes(action);
  }

  /** Whether any key bound to the action is down, muted or not, captured or not. */
  private anyDown(action: Action): boolean {
    for (const code of this.bindings[action]) if (this.down.has(code)) return true;
    return false;
  }

  /** Take this frame's press of a key, so nothing later in the frame sees it (a dance's flourish keys over the kit's slots). */
  consumeKey(code: string): boolean {
    return this.pressed.delete(code);
  }

  /**
   * Take every press of this frame, so nothing later in it sees any: a conversation holds the player's
   * keys while the world goes on (`captured` already stops a held key reading as held). The mouse's
   * movement and the wheel are the camera's and are left alone.
   */
  dropPresses(): void {
    this.pressed.clear();
  }

  /**
   * Rebind an action to one or more codes (KeyboardEvent.code, or Mouse0, Mouse1, Mouse2). An empty list
   * restores the default, unless `empty: 'none'` is asked for, which leaves the action with no key at all
   * and keeps it that way: the Controls page taking a key off an action, which would otherwise hand the
   * action straight back the very key it was taking.
   */
  bind(action: Action, codes: string[], opts?: { empty?: 'default' | 'none' }): void {
    if (!Object.hasOwn(DEFAULT_BINDINGS, action)) throw new Error(`no such action: ${action}; actions are ${Object.keys(DEFAULT_BINDINGS).join(', ')}`);
    const want = codes.length || opts?.empty === 'none' ? [...new Set(codes)] : [...DEFAULT_BINDINGS[action]];
    const next = { ...this.chosen, [action]: want };
    this.chosen = chosenBindings(next);
    this.settle();
  }

  /**
   * The Controls page's rebind: `action` takes `codes`, and `code`, the key just pressed for it (null for
   * Backspace), moves here from every other action that holds it rather than doing two things. An action
   * the player chose keys for is left with what it has left, nothing included, and keeps that. An action on
   * its defaults is left alone: the rule every load uses takes the key off it while this choice holds it and
   * gives it back the moment nothing does, so the page never writes an emptied default down as a choice. A
   * key two defaults share on purpose stays shared (`takesKeyFrom`). An empty `codes` takes the action's
   * keys off for good, which is what Backspace on its last key means.
   */
  assignKey(action: Action, codes: string[], code: string | null): void {
    if (!Object.hasOwn(DEFAULT_BINDINGS, action)) throw new Error(`no such action: ${action}`);
    const next: Partial<Record<Action, string[]>> = { ...this.chosen };
    if (code) {
      for (const a of Object.keys(DEFAULT_BINDINGS) as Action[]) {
        const had = next[a];
        if (!had || !had.includes(code) || !takesKeyFrom(action, a, code)) continue;
        next[a] = had.filter((x) => x !== code);
      }
    }
    next[action] = [...new Set(codes)];
    this.chosen = chosenBindings(next);
    this.settle();
  }

  resetBindings(): void {
    this.chosen = {};
    this.settle();
  }

  /**
   * Whether the player chose this action's keys, an empty list included: what tells an action left with no
   * key by somebody else's choice (which the game says once) from one emptied on purpose (which it never does).
   */
  chose(action: Action): boolean {
    return Object.hasOwn(this.chosen, action);
  }

  /** The player's choices as they were kept, read once as the game starts. */
  private loadBindings(): void {
    try {
      this.chosen = chosenBindings(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'));
    } catch {
      // Bad or missing storage: the defaults stand.
      this.chosen = {};
    }
    Object.assign(this.bindings, loadedBindings(this.chosen));
  }

  /** The bindings worked out again from the choices, by the load's own rule, and the choices kept. */
  private settle(): void {
    Object.assign(this.bindings, loadedBindings(this.chosen));
    try {
      const keep = bindingsToKeep(this.chosen);
      if (Object.keys(keep).length) localStorage.setItem(STORAGE_KEY, JSON.stringify(keep));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // No storage: the choices last this session.
    }
  }

  endFrame(): void {
    this.frames++;
    this.pressed.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    // This frame's mutes end with it; one held till its keys are up ends once they all are.
    this.mutedNow.length = 0;
    for (let i = this.mutedTillUp.length - 1; i >= 0; i--) {
      if (this.anyDown(this.mutedTillUp[i])) continue;
      this.mutedTillUp[i] = this.mutedTillUp[this.mutedTillUp.length - 1];
      this.mutedTillUp.length--;
    }
  }
}
