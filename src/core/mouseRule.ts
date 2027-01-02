// Who has the mouse, and with it the keyboard: one question, asked in one place (docs/lessons/ui.md).
//
// The browser either gives the pointer whole to the game (the pointer lock) or leaves it a plain cursor, and nearly everything
// that opens over the world wants the cursor. Each of them knows only that it has shut; whether the mouse then goes back to the
// game is this file's to say, out of everything that stands on the screen at that moment. So nothing remembers whether it was
// the one that freed the mouse, and a thing that opened meanwhile (the death card under a chat line) keeps what it needs.
//
// Pure: no page and no lock, so a node test walks every state (tools/swg/tests/mouseRule.test.ts).

/** What stands on the screen now. The game fills one record of it as it asks; none is made in a frame. */
export interface OnScreen {
  /** A character is in the world: not the character list, not the creator. */
  world: boolean;
  /** A loading screen has the screen: a journey, a teleport, coming round. */
  away: boolean;
  /** A panel, the Escape menu or the map. */
  panel: boolean;
  /** Down, until you come round: the card offering where is up. */
  dying: boolean;
  /** A conversation, or a call, which stands in the same band over everything else. */
  talk: boolean;
  /** The chat line is open. */
  typing: boolean;
  /** A trade: the world goes on beside it, and so does the other player. */
  trade: boolean;
  /** Another window that holds the mouse while the world goes on beside it: the debug menu. */
  window: boolean;
  /** The world editor with its cursor out (Point). */
  point: boolean;
}

export type MouseOwner = 'nobody' | 'panel' | 'death' | 'talk' | 'chat' | 'trade' | 'window' | 'editor' | 'game';

/**
 * Whose the mouse is, the first that holds: nobody's with no world to play in or a loading screen over it (the arrival asks
 * for it), a panel's, the death card's, a conversation's, the chat line's, a trade's, another window's beside the world, the
 * editor's cursor's, and the game's when none of them is up.
 */
export function mouseOwner(s: Readonly<OnScreen>): MouseOwner {
  if (!s.world || s.away) return 'nobody';
  if (s.panel) return 'panel';
  if (s.dying) return 'death';
  if (s.talk) return 'talk';
  if (s.typing) return 'chat';
  if (s.trade) return 'trade';
  if (s.window) return 'window';
  if (s.point) return 'editor';
  return 'game';
}

/** Whether the world is what the keyboard is on. The editor's Point has its cursor out and its keys live all the same. */
export function keysAreLive(owner: MouseOwner): boolean {
  return owner === 'game' || owner === 'editor';
}

/** What goes back to the game as something shuts: the mouse and the keys, the keys alone, or nothing, since somebody else has both. */
export type GivenBack = 'both' | 'keys' | 'nothing';

/** That answer. A page out of focus is given no pointer by any browser, so there it is the keys, and the mouse at the next click. */
export function givenBack(owner: MouseOwner, focused: boolean): GivenBack {
  if (owner === 'game') return focused ? 'both' : 'keys';
  return owner === 'editor' || owner === 'nobody' ? 'keys' : 'nothing';
}

/**
 * Whether a click on the world itself gives the game the mouse. It does over a chat line or the debug menu, which a click away
 * shuts; never over the death card, a conversation or a trade, whose own buttons the cursor is there for. A trade goes on until
 * somebody ends it: shut by a click that missed it, it would be back a moment later, and the keys the game's in between.
 */
export function clickTakes(owner: MouseOwner): boolean {
  return owner === 'game' || owner === 'chat' || owner === 'window';
}

/** Whether the chat line may open, and whether an open one may stay: not once a journey, a panel, a death or a conversation has the screen. */
export function lineMayStand(owner: MouseOwner): boolean {
  return owner === 'chat' || owner === 'trade' || owner === 'window' || keysAreLive(owner);
}

/**
 * Whether another player's question may be answered by its two keys. It stands over everything there is but a loading screen and a
 * conversation, which put it out of sight; and while you type a line the keys are letters.
 */
export function asksHearKeys(owner: MouseOwner): boolean {
  return owner !== 'nobody' && owner !== 'talk' && owner !== 'chat';
}

/** Whether the cursor is loose over the world, which the display says in words: not once the game has the lock, nor while one asked for is on its way (`held`). */
export function mouseIsLoose(owner: MouseOwner, held: boolean): boolean {
  return !held && (owner === 'window' || keysAreLive(owner));
}

/** What the player's own Escape out of the pointer lock does, or a click away to another window. */
export type LockLoss = 'nothing' | 'giveUpHand' | 'askAgain' | 'menu';

/**
 * That answer, for a lock the game really held. With something in hand the press gives that up and nothing more; the lock that
 * goes just after the key gave it up is asked for again; any other opens the menu. Out of focus what is in hand is kept.
 */
export function lockLoss(owner: MouseOwner, inHand: boolean, focused: boolean, justGaveUp: boolean): LockLoss {
  if (!keysAreLive(owner)) return 'nothing';
  if (inHand) return focused ? 'giveUpHand' : 'nothing';
  return justGaveUp ? 'askAgain' : 'menu';
}
