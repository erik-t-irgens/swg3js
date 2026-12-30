// Where the sun's three shadow maps end, as three's cascades ask for it (`CSM`'s `customSplitsCallback`, `mode: 'custom'`).
//
// Three's own `practical` split puts every break at a share of the whole shadow distance (half uniform, half logarithmic),
// so the near map grows with the distance: about 14 m at the Graphics page's 80 m, 54 m at its 320 m default and 134 m at
// 800 m, and a map is 2048 texels whatever it covers, so near shadows went from about 2 cm a texel to 15 as the slider rose.
// The owner kept every shadow slider at its bottom to keep the shadows round him sharp, and lost every shadow past a short
// range to do it (his words: "a near shadow would look good, a mid shadow would look OK, and a far shadow would be a
// suggestion - but right now all shadows are affected in quality"). So the near map ends at a reach of its own, whatever
// the distance; the middle map ends where the near reach and the whole distance meet on a log scale (their geometric
// mean, about 72 m at 320 m and 113 m at 800 m) unless a reach is given; and the far map takes the rest. Each map's blur
// is the page's softness times a share of its own, so how quality falls off with distance is the owner's to set.
//
// **While you ride a ship or a speeder the near map ends further off** (`nearReachRiding`). Hulls take the sun's shade, and
// the camera that follows a ship stands further from it than the near reach: an X-wing spans some 14 to 28 m from the eye,
// so at 16 m most of it was shaded by the middle map, whose texels are four times as coarse. The game says who rides
// (`rideShadows`, a frame's one word: the reach moves as you get in and as you leave, and the camera's zoom moves it only as
// the view goes into the pilot's seat or comes out of it).
// **From the pilot's own seat it ends nearer than on foot** (`nearReachSeat`): what is looked at there is a dashboard half a
// metre off, and the reach that holds a whole ship from behind smears the edge of the sun on it over some 40 cm.
//
// **A near reach is held to half the shadow distance**, which leaves the two maps past it room: so a longer reach never
// ends the near map nearer, at any distance.
//
// Every number here is ours and the owner's eye (CLAUDE.md, "Feel is the owner's"): live through
// `__debug.shadowPass({ splits })` and the `shadowPass` sliders in the debug menu. `scheme: 'practical'` is three's split
// exactly as it was, to compare. Pure: no three, so node's tests run it as the game does.

export type SplitScheme = 'near' | 'practical';

export interface ShadowSplitTune {
  /** 'near' (ships): the near map at a reach of its own. 'practical': three's own split over the whole distance, as before. */
  scheme: SplitScheme;
  /** Metres from the eye the near map ends at, up to half the shadow distance: 16 m is about 2 cm a texel at 2048. */
  nearReach: number;
  /**
   * The same while you ride a ship or a speeder, in place of `nearReach`. 30 m to start: the least that holds the whole of an
   * X-wing seen from behind, so its wings shade each other at the near map's texel (4.4 cm at 2048). What it costs is
   * sharpness, the owner's to weigh: ground shadows beside the ship about half as sharp as on foot, and past it, since the
   * middle map then runs further (98 m in place of 72 at 320 m), about a third softer.
   */
  nearReachRiding: number;
  /**
   * The same from the pilot's seat, with the cockpit round the eye. 2 m to start, the owner's choice by eye in play: it holds
   * the dashboard, the canopy's frame and the pilot, and there the sun's edge is cleanest. The nose, the wings and the ground
   * are past it, in the middle map, which then ends at 25 m in place of 98 at 320 m. At 30 m the edge on a dashboard is a smear
   * and light leaks in at its far corner; at 16 a round knob still shows grain.
   */
  nearReachSeat: number;
  /** Metres the middle map ends at; 0 is the geometric mean of the near reach in force and the shadow distance. */
  midReach: number;
  /** Each map's blur as a share of the page's softness (in that map's own texels), near to far. */
  soft: number[];
}

export const SHADOW_SPLIT_TUNE: ShadowSplitTune = {
  scheme: 'near',
  nearReach: 16,
  nearReachRiding: 30,
  nearReachSeat: 2,
  midReach: 0,
  soft: [1, 1, 1],
};

/** How far a break may be pushed toward its neighbours (shares of the next break) so the maps stay in order. */
const ORDER_GAP = 1.15;
/** The near reaches and the middle reach are held inside these, metres. */
const NEAR_MOST = 200;
const NEAR_LEAST = 2;
const MID_MOST = 4000;
const SOFT_LEAST = 0.25;
const SOFT_MOST = 4;

let version = 0;

/** Moves each time the tune does, so the world refits its cascades once on the next frame (`World.updateShadows`). */
export function shadowSplitsVersion(): number {
  return version;
}

/** Whether you ride a ship or a speeder now, and whether you look out from its pilot's seat, as the game last said. */
let riding = false;
let seated = false;

/** Told every frame; only a change moves anything, and then the cascades are refitted once, as for a slider. */
export function rideShadows(on: boolean, seat = false): void {
  if (on === riding && seat === seated) return;
  riding = on;
  seated = seat;
  version++;
}

/** The near reach in force now, metres: `nearReachSeat` from the pilot's seat, `nearReachRiding` while you ride, else `nearReach`. */
export function nearReachNow(tune: ShadowSplitTune = SHADOW_SPLIT_TUNE): number {
  return seated ? tune.nearReachSeat : riding ? tune.nearReachRiding : tune.nearReach;
}

/**
 * The cascades' breaks as three's `CSM` keeps them: each map's far end as a share of `far` (the lesser of the camera's far
 * plane and the shadow distance), ascending, the last always 1. `target` is three's own array, written in place.
 *
 * `asked` is the distance the player asked for where the maps are taken farther than that (a space zone's, `World.fitShadowReach`): all
 * but the widest end where they would at that distance, so what is near keeps its sharpness and the widest alone is spread.
 */
export function splitBreaks(amount: number, near: number, far: number, tune: ShadowSplitTune, target: number[], asked = far): void {
  target.length = 0;
  if (tune.scheme === 'near') {
    const whole = Math.min(asked, far);
    const reach = Math.min(nearReachNow(tune), whole / 2);
    let prev = 0;
    for (let i = 1; i < amount; i++) {
      let d: number;
      if (i === 1) d = reach;
      else if (i === 2 && amount === 3 && tune.midReach > 0) d = tune.midReach;
      else d = reach * (whole / reach) ** ((i - 1) / (amount - 1));
      // In order, and short of the next: each break at least a share past the last, the last before the far end.
      const least = prev * ORDER_GAP;
      const most = whole / ORDER_GAP ** (amount - i);
      d = Math.min(Math.max(d, least), most);
      prev = d;
      target.push(d / far);
    }
    target.push(1);
    return;
  }
  // Three's own `practical` split, written out as its `_getBreaks` writes it (lambda 0.5).
  for (let i = 1; i < amount; i++) {
    const uniform = (near + ((far - near) * i) / amount) / far;
    const log = (near * (far / near) ** (i / amount)) / far;
    target.push(uniform + (log - uniform) * 0.5);
  }
  target.push(1);
}

/** Each map's far end in metres for maps that reach `distance` (the far plane assumed beyond it) where `asked` was asked for, for the console and the tests. */
export function splitEnds(amount: number, near: number, distance: number, tune: ShadowSplitTune = SHADOW_SPLIT_TUNE, asked = distance): number[] {
  const breaks: number[] = [];
  splitBreaks(amount, near, distance, tune, breaks, asked);
  return breaks.map((b) => b * distance);
}

/** A map's share of the page's softness (1 past the table's end). */
export function softShare(i: number, tune: ShadowSplitTune = SHADOW_SPLIT_TUNE): number {
  const s = tune.soft[i];
  return typeof s === 'number' && Number.isFinite(s) ? s : 1;
}

/**
 * Move the split tune in memory (never saved), as `__debug.shadowPass({ splits })` and the sliders do: `scheme`,
 * `nearReach`, `nearReachRiding`, `nearReachSeat`, `midReach` and `soft` (an array near to far, or an object by index). Answers words for
 * anything refused or held, and moves the version only when something really changed.
 */
export function tuneShadowSplits(patch: Record<string, unknown>): string[] {
  const words: string[] = [];
  const t = SHADOW_SPLIT_TUNE;
  let moved = false;
  for (const k of Object.keys(patch)) {
    const v = patch[k];
    if (k === 'scheme') {
      if (v === 'near' || v === 'practical') {
        if (t.scheme !== v) (t.scheme = v), (moved = true);
      } else words.push("scheme is 'near' (the near map at a reach of its own) or 'practical' (three's split, as before)");
      continue;
    }
    if (k === 'nearReach' || k === 'nearReachRiding' || k === 'nearReachSeat' || k === 'midReach') {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        words.push(`${k} must be a number of metres`);
        continue;
      }
      const least = k === 'midReach' ? 0 : NEAR_LEAST;
      const most = k === 'midReach' ? MID_MOST : NEAR_MOST;
      const held = Math.min(most, Math.max(least, v));
      if (held !== v) words.push(`${k} held at ${held} (${least} to ${most} m${k === 'midReach' ? '; 0 is the near reach and the distance met halfway on a log scale' : ''})`);
      if (t[k] !== held) (t[k] = held), (moved = true);
      continue;
    }
    if (k === 'soft') {
      if (!v || typeof v !== 'object') {
        words.push('soft is an array of shares near to far, or an object of them by index');
        continue;
      }
      for (const key of Object.keys(v as object)) {
        const i = Number(key);
        const n = (v as Record<string, unknown>)[key];
        if (!Number.isInteger(i) || i < 0 || i > 7) {
          words.push(`soft has no map ${key}`);
          continue;
        }
        if (typeof n !== 'number' || !Number.isFinite(n)) {
          words.push(`soft[${i}] must be a number`);
          continue;
        }
        const held = Math.min(SOFT_MOST, Math.max(SOFT_LEAST, n));
        if (held !== n) words.push(`soft[${i}] held at ${held} (${SOFT_LEAST} to ${SOFT_MOST})`);
        while (t.soft.length <= i) t.soft.push(1);
        if (t.soft[i] !== held) (t.soft[i] = held), (moved = true);
      }
      continue;
    }
    words.push(`splits has no ${k} (scheme, nearReach, nearReachRiding, nearReachSeat, midReach, soft)`);
  }
  if (moved) version++;
  return words;
}
