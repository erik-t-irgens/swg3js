// How many frames a second the display shows, read from the browser's own frame stamps: no page may ask for it. The stamps follow the
// display's beat, so whatever slows the game down lengthens them by whole beats and never shortens one: the shortest that keeps coming back
// is the display's. The start of the game, where little is drawn, is where it shows first.
//
// Read by the player's "Frame rate to aim for", whose top it is (`qualityStarts.ts`). Pure and allocation-free: the frame calls it once.

/** The rate as read, frames a second; until it is, the most that setting may ever hold. */
export const DISPLAY_RATE = { hz: 240, read: false };

/** Frames of one length before that length is taken for the display's: a stray short one never is. */
export const DISPLAY_HITS = 24;
/** How far two frames of one length may differ, a share: the stamps waver by a fraction of a millisecond. */
const WAVER = 0.06;
/** A length that has not come back in this many frames was a stray, and is dropped for the next one met. */
const STRAY = 240;

/** The last stamp, the length being counted (0: none), its frames so far, and the frames since it last came. */
const SEEN = new Float64Array(4);

/**
 * One frame, by its stamp in milliseconds (`requestAnimationFrame`'s own argument): true on the frame the rate is first read or read
 * higher (the game moved to a quicker display). A slower display moved to in play is read at the next start of the game.
 */
export function displayFrame(stamp: number): boolean {
  const ms = stamp - SEEN[0];
  SEEN[0] = stamp;
  // (Two stamps alike, and the long frame back from a hidden tab.)
  if (!(ms > 2 && ms < 60)) return false;
  const at = SEEN[1];
  // Once read, only a shorter beat is looked for.
  if (DISPLAY_RATE.read && ms > (1000 / DISPLAY_RATE.hz) * (1 - WAVER)) return false;
  if (at === 0 || ms < at * (1 - WAVER) || ++SEEN[3] > STRAY) {
    SEEN[1] = ms;
    SEEN[2] = 1;
    SEEN[3] = 0;
    return false;
  }
  if (ms > at * (1 + WAVER)) return false;
  SEEN[2]++;
  SEEN[3] = 0;
  SEEN[1] = at + (ms - at) / SEEN[2];
  if (SEEN[2] < DISPLAY_HITS) return false;
  DISPLAY_RATE.hz = Math.round(1000 / SEEN[1]);
  DISPLAY_RATE.read = true;
  SEEN[1] = 0;
  return true;
}
