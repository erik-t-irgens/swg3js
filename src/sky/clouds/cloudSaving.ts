// The frame's one word on whether any sky can be seen from the room the camera is in. In a room with no way out in view and no window in
// any room that is, the clouds are not searched for, filled in, laid on or moved, and the haze's grid is not filled. The world is not
// drawn on such a frame, so what is left to read either is the background, where a wall's pieces do not meet to the last millimetre: a few
// points of it, bare of cloud. The cloud map, the clouds' baked light and their shadow go on, since they are slow to make and the ground
// outside reads them.
//
// Pure: numbers alone, so the haze's tables and the clouds' pass read the same answer and a node test runs it as it stands.

/**
 * Seconds both are still worked after the sky could last be seen. The clouds are filled in over sixteen frames, so a door that comes back
 * into view after they were left out shows them soft for that long; within this time nothing was left out, so turning the head in a
 * doorway changes nothing. A second and a half is longer than a glance to the side and back.
 */
export const LINGER = 1.5;

/** Whether the frame about to be drawn shows any sky, handed over before the haze is filled and the clouds are drawn. */
export const SHUT = {
  /** The camera is in a building and no sky can be seen from it: no way out in view, and no window (`PortalRenderer.noSky`). */
  none: false,
  /** A loading screen or a journey: what they wait for must be made, so nothing is left out. */
  held: false,
  /** The frame's seconds. */
  dt: 0.5,
  /** Seconds since the sky could last be seen. */
  gone: 0.5,
  /** The answer: the clouds and the haze's grid are left out of this frame. */
  now: false,
};

/** The answer for this frame from what was handed over, once a frame. Its numbers go by fields, so nothing is allocated. */
export function shutStep(): void {
  const S = SHUT;
  if (!S.none || S.held) {
    S.gone = 0;
    S.now = false;
    return;
  }
  if (S.dt > 0) S.gone += S.dt;
  S.now = S.gone > LINGER;
}
