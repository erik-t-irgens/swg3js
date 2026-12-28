// The planet viewer's frame from the ground, held to the game's (the viewer's fix of 5 December, part 2; the words over the
// page's list of the sky, `viewer/app.js`, and `placeview.js`'s aim). His words: on the ground the game's bodies had their size, "but when I go to the viewer
// it seems like it's all off". Taken apart on one frame of the game's (the match), the viewer's sky is the game's to the
// thousandth of a degree, and live both read the same wall clock; what differed was the frame: choosing a body widened the
// view to fit it whole (81 degrees for Endor's giant, 110 for Yavin Prime), where the game draws at its 60, so a body looked
// up to two and a half times smaller across the picture. Pure: the page and the node tests read the same rules.

export const GAME_FRAME = {
  /**
   * The game's field of view, vertical degrees, where no frame of the game's has been handed over: its settings' start
   * (`src/core/settings.ts`), what a player sees until he moves it. A frame handed over (`__viewer.match`) brings his own.
   */
  fov: 60,
  /** How far the viewer's field may stand from the game's before the page says the bodies look another size (degrees; a slider's step is 1). */
  near: 0.5,
} as const;

/** Whether a frame handed over brings the game's own field of view (his setting, which the viewer cannot read otherwise). */
export function fovHandedOver(match: { camera?: { fov?: unknown } } | null | undefined): boolean {
  const f = match?.camera?.fov;
  return typeof f === 'number' && Number.isFinite(f) && f > 1 && f < 179;
}

/** The field of view of the game: the frame handed over, else the game's start. */
export function gameFov(match: { camera?: { fov?: unknown } } | null | undefined): number {
  return fovHandedOver(match) ? (match!.camera!.fov as number) : GAME_FRAME.fov;
}

/** How many times larger across the picture a body looks at the field `fov` than at the game's `game` (under 1: smaller). */
export function looksTimes(fov: number, game: number): number {
  const D = Math.PI / 360;
  return Math.tan(game * D) / Math.tan(fov * D);
}

/**
 * Choosing a body from the ground: where the camera turns. Its yaw is the body's; the pitch keeps the horizon at the frame's
 * foot (14 degrees under it) where it can and the body's top 4 degrees inside the frame, a body under the horizon looked for
 * at 12 up. `held` is the game's field of view, kept as it is; null widens the field to fit the body whole (from 60 to 110),
 * the viewer's own framing.
 */
export function groundAim(pitch: number, size: number, shown: boolean, held: number | null): { fov: number; pitch: number } {
  const half = (size || 1) / 2;
  const top = pitch + half + 4;
  const fov = held ?? Math.max(60, Math.min(110, Math.max((size || 1) * 2.2, top + 14)));
  if (!shown || pitch < -2) return { fov, pitch: 12 };
  return { fov, pitch: Math.max(0, Math.min(89, Math.max((top - 14) / 2, top - fov / 2))) };
}

export interface FrameState {
  /** Draw as the game does is ticked. */
  gameLook: boolean;
  /** The world's system: its name, whether it is applied, and whether the page previews it unapplied; null where it has none. */
  system: { name: string; applied: boolean; preview: boolean } | null;
  /** The field of view on show, and the game's. */
  fov: number;
  game: number;
  /** The page's clock follows the wall (the game's sky is always now). */
  live: boolean;
  /**
   * (The checker's mend, 5 Dec) The hour is the page's own slider, which no clock of the game's moves: a world under SWG's sky
   * (or a first-round sky of one world), whose game hour turns on the game's own day, which the page cannot read. Absent: false.
   */
  ownHour?: boolean;
  /** (The checker's mend) The game's field of view came with a frame handed over, else it is the game's start. Absent: true. */
  gameKnown?: boolean;
  /** A frame of the game's held on this world: its name (its camera, hour and field are the game's), else null. */
  held: string | null;
  world: string;
}

/** One clause of the page's line: its words, and (`fov`) whether it offers the game's field back. */
export interface FrameNote {
  key: 'held' | 'gameLook' | 'preview' | 'unapplied' | 'fov' | 'clock' | 'same';
  text: string;
}

const fmt = (x: number): string => (Math.round(x * 10) / 10).toString();

/**
 * The page's line from the ground: each way the picture is not what the game draws on this world now, in plain words;
 * where there is none, one clause saying it is. Draw as the game does off and a system unapplied were settings he could not
 * see from the picture; the field of view is the difference the match found.
 */
export function frameNotes(s: FrameState): FrameNote[] {
  const out: FrameNote[] = [];
  if (s.held) {
    out.push({ key: 'held', text: `The game's frame "${s.held}" is held: its camera, its hour and its field of view (${fmt(s.game)}°), as the game drew them.` });
    if (!s.gameLook) out.push({ key: 'gameLook', text: 'Draw as the game does is off: the sizes, the light and the air are the viewer\'s own.' });
    return out;
  }
  if (!s.gameLook) out.push({ key: 'gameLook', text: 'Draw as the game does is off: the sizes, the light and the air here are the viewer\'s own, not the game\'s.' });
  if (s.system && s.system.preview) out.push({ key: 'preview', text: `Previewing ${s.system.name}: the game draws SWG's sky over ${s.world} until you apply it.` });
  else if (s.system && !s.system.applied) out.push({ key: 'unapplied', text: `${s.system.name} is not applied: the game and this view draw SWG's sky over ${s.world}, not the system's.` });
  // (the checker's mend) with no frame handed over the game's field is its start, which his own setting may have moved
  const start = s.gameKnown === false ? "the game's start; a frame of the game's handed over brings your own setting" : '';
  if (Math.abs(s.fov - s.game) > GAME_FRAME.near) {
    const k = looksTimes(s.fov, s.game);
    const how = k < 1 ? `${fmt(1 / k)} times smaller` : `${fmt(k)} times larger`;
    out.push({ key: 'fov', text: `Field of view ${fmt(s.fov)}°: the game draws ${fmt(s.game)}°${start ? ` (${start})` : ''}, so every body looks ${how} across the picture than in the game.` });
  }
  // (the checker's mend) under SWG's sky the hour is the slider's own whether it moved or not: never said to be the game's
  if (s.ownHour) out.push({ key: 'clock', text: `The hour here is this page's own slider: the game turns ${s.world}'s sky by its own day, which the viewer cannot read (a frame of the game's handed over brings its hour).` });
  else if (!s.live) out.push({ key: 'clock', text: 'The hour or the date is moved off now: the game draws the sky of now (Now puts it back).' });
  if (!out.length) out.push({ key: 'same', text: `As the game draws it now: the same bodies, hour and field of view (${fmt(s.game)}°${start ? `, ${start}` : ''}).` });
  return out;
}
