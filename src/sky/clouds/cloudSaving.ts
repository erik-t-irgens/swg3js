// Three ways the sky can cost the card less that change what is seen at some moment, each off until the owner has looked at it, and the
// frame's one word on whether any sky can be seen from the room.
//
// What the owner keeps becomes the way it is done and its switch goes with it; what is not kept goes with its code. With all three off
// every frame is drawn as if none of them were here.
//
// Pure: numbers alone, so the haze's tables and the clouds' pass read the same answer and a node test runs it as it stands.

/** The switches (0 off, 1 on) and the two numbers that go with them. */
export const SAVING = {
  /**
   * In a room with no way out in view and no window in any room that is, the clouds are not searched for, filled in, laid on or moved,
   * and the haze's grid is not filled. The world is not drawn on such a frame, so what is left to read either is the background, where a
   * wall's pieces do not meet to the last millimetre: a few points of it, bare of cloud. The cloud map, the clouds' baked light and their
   * shadow go on, since they are slow to make and the ground outside reads them.
   */
  rooms: 0,
  /**
   * Seconds both are still worked after the sky could last be seen. The clouds are filled in over sixteen frames, so a door that comes back
   * into view after they were left out shows them soft for that long; within this time nothing was left out, so turning the head in a
   * doorway changes nothing. A second and a half is longer than a glance to the side and back. At 0 they are left out on the first frame.
   */
  linger: 1.5,
  /**
   * The clouds' filling-in answers "no cloud" at once for whatever ends under the lowest cloud while the eye is under it too: ground,
   * walls, and sky so near the level that its ray never climbs to a cloud within the reach.
   */
  ground: 0,
  /**
   * On foot the high clouds' sheet takes the sky's own motion in the edge smoothing, in place of its drift and the camera's travel
   * worked out for every pixel.
   */
  high: 0,
  /**
   * The camera's speed (metres a second) up to which `high` holds. The sprint is 7 and the camera swings round the figure as it turns, so
   * twice the sprint holds on foot and lets go on anything driven or flown. Past the sheet's own wind (20 to 35) the camera's travel would
   * be the larger part of what is left out.
   */
  slow: 14.5,
};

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
  if (!S.none || S.held || !(SAVING.rooms > 0.5)) {
    S.gone = 0;
    S.now = false;
    return;
  }
  if (S.dt > 0) S.gone += S.dt;
  S.now = !(SAVING.linger > 0) || S.gone > SAVING.linger;
}

/** What each word of the console's `saving({ ... })` may be. */
const HOLDS: Record<keyof typeof SAVING, [number, number]> = { rooms: [0, 1], linger: [0, 30], ground: [0, 1], high: [0, 1], slow: [0, 200] };

/** The record set by hand (`__debug.saving({ rooms, ground, high, linger, slow })`): what was not taken, in words. */
export function setSaving(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!(k in SAVING)) {
      said.push(`no word '${k}' here: it knows ${Object.keys(SAVING).join(', ')}`);
      continue;
    }
    const key = k as keyof typeof SAVING;
    const [least, most] = HOLDS[key];
    const n = Number(v);
    if (!Number.isFinite(n)) said.push(`${k}: ${String(v)} is not a number`);
    else if (most === 1) SAVING[key] = n > 0.5 ? 1 : 0;
    else {
      SAVING[key] = Math.min(most, Math.max(least, n));
      if (SAVING[key] !== n) said.push(`${k}: held to ${SAVING[key]}`);
    }
  }
  return said;
}

/** The record in words, for the console (`wayOutInView` is true for a window as well as for a door). */
export function savingReport(): Record<string, unknown> {
  const S = SAVING;
  return {
    rooms: S.rooms > 0.5 ? `on: no clouds and no haze's grid in a room with no way out and no window in view, ${S.linger > 0 ? `${S.linger} s after one was last seen` : 'from its first frame'}` : 'off',
    ground: S.ground > 0.5 ? "on: the clouds' filling-in is done at once with whatever ends under the lowest cloud" : 'off',
    high: S.high > 0.5 ? `on: the high clouds move as the sky does while the camera goes slower than ${S.slow} m/s` : 'off',
    linger: S.linger,
    slow: S.slow,
    now: { wayOutInView: !SHUT.none, leftOut: SHUT.now },
  };
}
