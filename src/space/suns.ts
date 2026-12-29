// Which star lights a space zone, and what stops the light from carrying past it.
//
// The game's files never say which star is the sun. A zone's terrain file gives a handful of star
// sprites (a disc, a glow, or both, at a yaw and a pitch) and two parallel lights, and in ten of the
// twelve zones the first light points between 28 and 119 degrees away from the brightest star, so
// taking the file's light as the sun lights the ship from empty sky. The rules here are therefore
// OURS, not the game's, and every pick says which rule chose it so the console can show it.
//
// One pick serves everything that needs a sun -- the main light, its shadows and the lens flare --
// so they can never disagree. A star within a few degrees of the sun is folded in as
// a companion: it takes the flare's second slot and gets no light of its own, which is how a zone
// with a close pair of suns shows both without changing the number of lights in the scene.
//
// Nothing is imported but the flare's own constants (a module that imports nothing itself), so the
// game and `tools/swg/tests/suns.test.ts` run exactly the same code.
// The `.ts` is what lets plain node run this module and its test (tsconfig allows it; Vite is happy either way).
import { MAX_FLARE_SOURCES, SECOND_STAR_RATIO } from '../core/fx/flareMath.ts';

/** A star sprite of a space zone, as the pack's `space.celestials` gives it. */
export interface SunStarSprite {
  shader: string;
  size: number;
  yaw: number;
  pitch: number;
  /** Whether the sprite's texture is there; one without is never drawn and never counts. */
  hasImage: boolean;
}

/** One of a zone's parallel lights, as the pack gives it. */
export interface SunZoneLight {
  yaw: number;
  pitch: number;
}

/** The star sprites that share one direction: the zone's idea of a single star. */
export interface SunStarGroup {
  yaw: number;
  pitch: number;
  /** The largest `cels_star` back in the group (the disc), 0 without one. */
  discSize: number;
  /** The largest `starglow` in the group, 0 without one. */
  glowSize: number;
  /** How bright it reads: the glow plus a quarter of the disc, which is the lens flare's own ranking. */
  score: number;
  /** The flare's amplitude for this group, filled by `pickSuns` for the sources it returns. */
  weight: number;
}

/** How the sun was chosen. `glow` and `disc` are our two rules; `light` is the fallback for a zone with no star at all. */
export type SunRule = 'glow' | 'disc';
export const SUN_RULES: readonly SunRule[] = ['glow', 'disc'];

/** A direction in this engine's axes (the sky's mirrored X), as three plain numbers. */
export interface SunDirection {
  x: number;
  y: number;
  z: number;
}

export interface SunPick {
  /** Our brightness rule, our disc rule, or the zone's own first light where it has no stars. */
  chosenBy: SunRule | 'light';
  /** Towards the sun, unit length. */
  dir: SunDirection;
  /** The star chosen, or null where the zone has no star sprite and the file's light stands in. */
  sun: SunStarGroup | null;
  /** A star within COMPANION_DEGREES of the sun: the flare's second slot, and no light of its own. */
  companion: SunStarGroup | null;
  /** With no companion, the next brightest star when it is nearly as bright as the sun: the flare's second slot, as before. */
  second: SunStarGroup | null;
  /** Every group the zone has, brightest first. */
  groups: SunStarGroup[];
  /** Degrees between the zone's own first light and the sun chosen; null when the zone has no light. */
  lightOffDegrees: number | null;
}

/**
 * How near a second star must be to the sun to be its companion, in degrees. INVENTED: the two
 * retail pairs are 2 and 5 degrees apart and no other star in any zone is nearer than 33 degrees
 * to its zone's sun, so anything from about 8 to 30 would pick the same pairs.
 */
export const COMPANION_DEGREES = 6;

/**
 * Every number of this sky that we chose rather than read, live through
 * `__debug.suns({ companionDegrees, standInDistance })` and saved nowhere. `companionDegrees` takes
 * effect at once; `standInDistance` is read when a zone's bodies are built, so it shows on the next
 * arrival.
 *
 * `standInDistance`: metres, INVENTED. A zone's planets and moons are pictures on the sky with no
 * true distance, so what writes depth for them stands here. It is a distance and not a share of the
 * far plane because the far plane is not a constant: a jump pulls the camera's in to a few hundred
 * metres while the tunnel is closed, and a zone loaded in that moment would have put every
 * stand-in in the ship's face for the life of the zone. Three constraints set 7500 m at the
 * camera's 9000 m far plane: beyond everything the streamer places (its widest tier reaches 1700 m
 * times the space reach of 3, plus the widest model's own radius); under the depth past which the
 * flare counts a pixel as open sky (`SKY_SHARE` of the far plane) by far more than the depth
 * buffer's step out there (about 70 m a step at 24 bits with a 0.05 m near plane), so a planet is
 * never taken for sky; and inside the far plane, so it is drawn.
 */
/**
 * `quadAt`, `quadTan`, `quadMargin`: metres and two ratios, all three INVENTED, for the depth
 * stand-in of a body that stands somewhere rather than hanging on the sky. Such a body's angle grows
 * as a ship closes on it, so geometry built for one angle cannot follow it and its stand-in is a flat
 * quad turned square to it, hung `quadAt` from the camera: near enough that however wide it has to be
 * its corners stay well inside the far plane, far enough to be clear of the near plane and of
 * anything drawn in the cockpit. `quadTan` caps how wide it may be asked to be (the tangent of the
 * body's half-angle runs away at a right angle, and the cap is reached only from inside about a
 * hundredth of the body's own radius of its surface, where nothing puts a ship). `quadMargin` is the
 * little over the disc's own width that keeps the traced limb inside the quad's edge rather than on
 * it -- the number to turn if the limb ever shows a seam.
 */
export const SPACE_SKY_TUNE = { companionDegrees: COMPANION_DEGREES, standInDistance: 7500, quadAt: 20, quadTan: 40, quadMargin: 1.06 };

/** Tune them live (`__debug.suns`); every one is held where it cannot break the band the stand-in sits in. */
export function tuneSpaceSky(patch: { companionDegrees?: number; standInDistance?: number; quadAt?: number; quadTan?: number; quadMargin?: number }): typeof SPACE_SKY_TUNE {
  if (patch.companionDegrees !== undefined) SPACE_SKY_TUNE.companionDegrees = clamp(patch.companionDegrees, 0, 90);
  if (patch.standInDistance !== undefined) SPACE_SKY_TUNE.standInDistance = clamp(patch.standInDistance, 100, 100000);
  if (patch.quadAt !== undefined) SPACE_SKY_TUNE.quadAt = clamp(patch.quadAt, 1, 500);
  if (patch.quadTan !== undefined) SPACE_SKY_TUNE.quadTan = clamp(patch.quadTan, 1, 1000);
  if (patch.quadMargin !== undefined) SPACE_SKY_TUNE.quadMargin = clamp(patch.quadMargin, 1, 4);
  return SPACE_SKY_TUNE;
}

/**
 * The deepest a standing body's stand-in may write, in metres: `standInDistance`, and with a far plane
 * pulled in (a jump's), this share of it: inside it, and under the flare's own `SKY_SHARE` of it by many
 * steps of the depth buffer, so a planet never reads as open sky on the rounding.
 */
const BODY_FAR_SHARE = 0.92;
export function standingBodyMaxDepth(far: number): number {
  return Math.min(SPACE_SKY_TUNE.standInDistance, far * BODY_FAR_SHARE);
}

/**
 * Where a sky body's depth stand-in stands, and how much sky it covers: far enough out that
 * everything real in the zone draws in front of it, and exactly the body's own half-angle wide.
 *
 * The body itself is drawn near and small, so that it is lit and sorted with the sky, and writes no
 * depth at all; the stand-in writes only depth. It is a cap of a sphere centred on the camera, so
 * every point of it is the same distance away in every direction and none of it can cross the far
 * plane. It must be real geometry: a `THREE.Sprite` takes its whole face's depth from its centre's
 * (three's sprite program moves only x and y in view space), so a wide body far off the view axis
 * would have laid a screen-filling quad across the view at a few hundred metres and hidden the
 * zone. The stand-in never stands nearer than the far side of the body it stands for.
 */
export function spaceBodyStandIn(radius: number, distance: number): { distance: number; halfAngle: number } {
  const d = Math.max(SPACE_SKY_TUNE.standInDistance, distance + Math.max(0, radius));
  const sin = clamp(radius / Math.max(1e-3, distance), 0, 1);
  return { distance: d, halfAngle: Math.asin(sin) };
}

/**
 * A zone's sky bodies' draw order (the planet viewer's fix of 5 Dec). Every body hangs at the same reach (2600 m) and writes
 * no depth, so which of two overlapping bodies is drawn last is the one seen: under one order for all, three sorted them by
 * their depth in the view, which turns over as the camera turns, and a farther gas giant's dark side was laid over a nearer
 * moon's lit edge at one pitch and under it at the next. So each body is ranked by its true distance (the zone's file's, or
 * the one he set in the space body viewer), the farthest first: `first` the farthest body's order and `step` between each
 * rank, all of them between the stars' quads (-5) and the nebulae's sheets (-2). A body's air shells come `airAfter` behind
 * its own order, before the next nearer body. Equal distances keep the file's rows' order. Not dials: an order, not a look.
 */
export const SPACE_BODY_ORDER = { first: -4.4, step: 0.01, airAfter: 0.005, most: 80 } as const;

/** Each distance's draw order (`SPACE_BODY_ORDER`): the farthest first, ties in the order given. Made once at a zone's screen. */
export function spaceBodyOrders(distances: readonly number[]): number[] {
  const at = distances.map((d, i) => ({ d: Number.isFinite(d) && d > 0 ? d : 0, i }));
  at.sort((a, b) => b.d - a.d || a.i - b.i);
  const out = new Array<number>(distances.length);
  const O = SPACE_BODY_ORDER;
  for (let k = 0; k < at.length; k++) out[at[k].i] = O.first + O.step * Math.min(k, O.most);
  return out;
}

/**
 * The depth a point of the stand-in writes: the depth buffer holds distance along the camera's own
 * forward axis, not distance from the camera, so a point of the cap `angle` off that axis is
 * nearer in depth by its cosine. Everything the frame's depth is read against -- the flare's sky
 * test above all -- must hold for the whole cap, corner of the screen included.
 */
export function standInViewDepth(distance: number, angleOffAxis: number): number {
  return distance * Math.cos(clamp(angleOffAxis, 0, Math.PI / 2));
}

/** Where a body that stands somewhere is drawn this frame, and what its stand-in needs. */
export interface StandingBodyPlace {
  /** How far out the picture is drawn, and the scale that keeps the angle it covers exact. */
  drawnAt: number;
  scale: number;
  /** The tangent of the body's own half-angle, held to `tanCap`; how wide the stand-in's quad is at 1 m. */
  tan: number;
  /** Drawn depth times this is true depth: the shader traces the drawn sphere, which a float can hold. */
  depthScale: number;
}

/**
 * A body that stands somewhere in the zone, rather than hanging on the sky, placed for one frame.
 *
 * It is drawn at its true direction and pulled in to no further than `pullTo`, scaled by the same
 * ratio, so radius over distance -- the angle it covers on the screen -- is exactly what it truly
 * is at any distance, and it grows with true parallax as a ship closes on it. Nothing is allocated:
 * the answer is written into `out`.
 *
 * `tanCap` holds how wide its depth stand-in's quad may be asked to be. The quad only has to cover
 * the body's disc, and the tangent runs away at a right angle; the cap is reached only from inside
 * about a hundredth of the body's own radius of its surface, which nothing puts a ship inside.
 */
export function standingBodyPlace(radius: number, distance: number, pullTo: number, tanCap: number, out: StandingBodyPlace): StandingBodyPlace {
  const d = Math.max(1e-3, distance);
  out.drawnAt = Math.min(d, pullTo);
  out.scale = out.drawnAt / d;
  out.depthScale = 1 / out.scale;
  const sin = clamp(radius / d, 0, 0.9999);
  out.tan = Math.min(tanCap, sin / Math.sqrt(1 - sin * sin));
  return out;
}

/**
 * The depth a standing body's stand-in writes for a ray `angleOffAxis` from the body's middle: the
 * true surface under that pixel along the camera's forward axis, held under `maxDepth` so it always
 * stays inside the far plane; null where the ray misses the body and the stand-in writes nothing.
 *
 * This is what the shader works out, in the same steps: the pixel's ray against the sphere, the
 * nearer crossing, then that point's depth along the view axis. The shader traces the drawn sphere
 * and multiplies by `depthScale`, which is the same number, only small enough for a float.
 */
export function standingBodyDepth(radius: number, distance: number, angleOffAxis: number, maxDepth: number): number | null {
  const a = clamp(angleOffAxis, 0, Math.PI);
  const b = distance * Math.cos(a);
  const c = distance * distance - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const root = Math.sqrt(disc);
  let t = b - root;
  if (t < 0) t = b + root;
  if (t < 0) return null;
  // The hit's distance along the view axis, not from the camera.
  return Math.min(maxDepth, Math.max(0.1, t * Math.cos(a)));
}

/**
 * Which of the environment file's own bodies a sky builds, and how many it leaves standing. Every
 * space zone's environment file is the same ground sky -- a sun, two moons and two planet pictures
 * -- copied byte for byte into all of them, with none at all for the orbit added last, so in space
 * none of it is built: no sprite, no material, no program.
 */
export function environmentBodies(space: boolean, present: readonly unknown[]): { build: boolean; leftOut: number } {
  return { build: !space, leftOut: space ? present.filter((b) => !!b).length : 0 };
}

/** Towards a body the client places by yawing then pitching (degrees), in this engine's axes: the same convention as the sky's sprites. */
export function sunDirection(yawDeg: number, pitchDeg: number): SunDirection {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const c = Math.cos(pitch);
  return { x: c * Math.sin(yaw), y: Math.sin(pitch), z: -c * Math.cos(yaw) };
}

/**
 * How a space zone's star stands in the sky: its quad's own +Z turned onto the way back to the
 * camera (the sky group's origin, which is where the camera always is), then rolled about that axis
 * by the roll the file gives. Returned as a quaternion (x, y, z, w) worked out exactly as three
 * would, so the game and the test cannot drift apart. `dir` is the way the star hangs, unit length.
 *
 * A quad turned once like this faces the camera for the life of the zone and costs nothing per
 * frame, because the group follows the camera's place and never turns -- which is the whole reason
 * the stars are quads and not sprites, a sprite being upright on the screen and so rolling with the
 * camera while the sky it belongs to stays where it is.
 */
export function starQuadTurn(dir: SunDirection, rollDegrees: number): [number, number, number, number] {
  const q = { _x: 0.5, _y: 0.5, _z: 0.5, _w: 0.5 };
  starQuadTurnInto(new Float64Array([dir.x, dir.y, dir.z]), 0, starQuadRoll(rollDegrees), q);
  return [q._x, q._y, q._z, q._w];
}

/**
 * That turn written in place, for a star that crosses the sky of a zone in true orbit: the way it hangs is `dir`'s three numbers from
 * `at` on, `roll` the sine and cosine of half the file's roll (`starQuadRoll`, worked once), `out` a quaternion's own fields. A frame
 * calls it: nothing is made.
 */
export function starQuadTurnInto(dir: Float64Array, at: number, roll: { readonly s: number; readonly c: number }, out: { _x: number; _y: number; _z: number; _w: number }): void {
  // The turn from (0, 0, 1) back along the way the star hangs, which is the way to the camera: the cross product (none of it about
  // z), and one plus the dot.
  let x = dir[at + 1];
  let y = -dir[at];
  let w = 1 - dir[at + 2];
  if (w < 1e-8) {
    // Straight behind: half a turn, about an axis across the quad (the one three itself picks).
    x = 0;
    y = -1;
    w = 0;
  }
  const len = Math.sqrt(x * x + y * y + w * w);
  x /= len;
  y /= len;
  w /= len;
  // Times a turn about the quad's own Z, which that first turn has pointed at the camera.
  const s = roll.s;
  const c = roll.c;
  out._x = x * c + y * s;
  out._y = y * c - x * s;
  out._z = w * s;
  out._w = w * c;
}

/** Half a star's roll as `starQuadTurnInto` reads it. */
export function starQuadRoll(rollDegrees: number): { readonly s: number; readonly c: number } {
  const half = (rollDegrees * Math.PI) / 360;
  return { s: Math.sin(half), c: Math.cos(half) };
}

/** Degrees between two yaw/pitch places on the sky. */
export function degreesApart(aYaw: number, aPitch: number, bYaw: number, bPitch: number): number {
  const a = sunDirection(aYaw, aPitch);
  const b = sunDirection(bYaw, bPitch);
  const dot = clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1);
  return (Math.acos(dot) * 180) / Math.PI;
}

/**
 * The zone's star sprites gathered into groups by the direction they share, brightest first. The
 * score is the flare's own: the largest glow plus a quarter of the largest disc, so a big bare disc
 * never outranks a blazing glow. Ties break by yaw then pitch, so the order never depends on the
 * file's order.
 */
export function starGroups(sprites: readonly SunStarSprite[]): SunStarGroup[] {
  const byPlace = new Map<string, SunStarGroup>();
  for (const s of sprites) {
    if (!s || !s.hasImage) continue;
    const key = `${s.yaw}|${s.pitch}`;
    let g = byPlace.get(key);
    if (!g) {
      g = { yaw: s.yaw, pitch: s.pitch, discSize: 0, glowSize: 0, score: 0, weight: 0 };
      byPlace.set(key, g);
    }
    const size = s.size > 0 ? s.size : 0;
    if (s.shader.includes('starglow')) g.glowSize = Math.max(g.glowSize, size);
    else if (s.shader.includes('cels_star')) g.discSize = Math.max(g.discSize, size);
  }
  const out: SunStarGroup[] = [];
  for (const g of byPlace.values()) {
    if (g.glowSize <= 0 && g.discSize <= 0) continue;
    g.score = g.glowSize + 0.25 * g.discSize;
    out.push(g);
  }
  out.sort((a, b) => b.score - a.score || a.yaw - b.yaw || a.pitch - b.pitch);
  return out;
}

/** The star that keeps the sun company: the brightest with a glow that hangs within a few degrees of it (`SPACE_SKY_TUNE.companionDegrees`), or null. */
export function companionOf<G extends { readonly yaw: number; readonly pitch: number; readonly glowSize: number; readonly score: number }>(groups: readonly G[], sun: G): G | null {
  let companion: G | null = null;
  for (const g of groups) {
    if (g === sun || g.glowSize <= 0) continue;
    if (degreesApart(sun.yaw, sun.pitch, g.yaw, g.pitch) > SPACE_SKY_TUNE.companionDegrees) continue;
    if (!companion || g.score > companion.score) companion = g;
  }
  return companion;
}

/**
 * Which of the suns of a zone in true orbit a star of SWG's draws, in the game and on the space body viewer's page: the star that lights
 * the zone (`sun`) the first; the one that keeps it company the second, or, under one sun, the first's own disc where that has none
 * (Endor's); any other none (-1), since it would be a sun that is not there.
 */
export function sunOfStar<G extends { readonly discSize: number }>(star: G, sun: G | null, companion: G | null, suns: number): -1 | 0 | 1 {
  if (star === sun) return 0;
  if (!sun || star !== companion) return -1;
  if (suns > 1) return 1;
  return sun.discSize <= 0 && star.discSize > 0 ? 0 : -1;
}

/**
 * Which star is this zone's sun, which star keeps it company, and which way the light comes from.
 *
 * `glow` (the default) takes the brightest group by the flare's own ranking, so the light and the
 * flare always agree. `disc` takes the largest disc instead, which is the other reading of "the star
 * you can see"; the two differ most where a big dim disc hangs away from a small blazing glow.
 * A zone with no star sprite at all keeps the file's first light, as before.
 */
export function pickSuns(sprites: readonly SunStarSprite[], lights: readonly SunZoneLight[], rule: SunRule = 'glow'): SunPick {
  const groups = starGroups(sprites);
  const light = lights[0] ?? null;
  const lightDir = light ? sunDirection(light.yaw, light.pitch) : null;
  if (!groups.length) {
    return { chosenBy: 'light', dir: lightDir ?? { x: 0, y: 0, z: -1 }, sun: null, companion: null, second: null, groups, lightOffDegrees: null };
  }
  // Only a star with a glow may be the sun, under either rule. The flare draws a star from its
  // glow, so a sun without one would light the zone from a place the flare could not follow and
  // leave the orbit with no flare at all -- the very thing one pick for everything is meant to
  // stop. A zone of bare discs is lit by the largest of them and simply has nothing to flare.
  const glowing = groups.filter((g) => g.glowSize > 0);
  const candidates = glowing.length ? glowing : groups;
  let sun = candidates[0];
  if (rule === 'disc') {
    // The largest disc; among equal discs the brighter glow, which keeps the order settled.
    for (const g of candidates) if (g.discSize > sun.discSize || (g.discSize === sun.discSize && g.score > sun.score)) sun = g;
  }
  // The flare's amplitudes, as the flare has always scaled them: the sun near full, the second in proportion.
  sun.weight = Math.min(1, Math.max(0.4, sun.score));
  const companion = companionOf(groups, sun);
  // With no companion the next brightest star keeps the flare's second slot, as it had before, but
  // only when it is nearly as bright: a faint star has no business flaring beside a sun.
  let second: SunStarGroup | null = null;
  if (!companion && MAX_FLARE_SOURCES > 1) {
    for (const g of groups) {
      if (g === sun || g.glowSize <= 0 || g.score < SECOND_STAR_RATIO * sun.score) continue;
      if (!second || g.score > second.score) second = g;
    }
  }
  const partner = companion ?? second;
  // Held to a full amplitude like the sun's own: under the disc rule the sun is not the brightest
  // star, so a partner brighter than it would otherwise be handed a weight above one.
  if (partner) partner.weight = sun.score > 0 ? Math.min(1, (sun.weight * partner.score) / sun.score) : 0;
  return {
    chosenBy: rule,
    dir: sunDirection(sun.yaw, sun.pitch),
    sun,
    companion,
    second,
    groups,
    lightOffDegrees: light ? degreesApart(sun.yaw, sun.pitch, light.yaw, light.pitch) : null,
  };
}

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}
