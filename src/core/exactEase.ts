/**
 * Movement wave 0, part 0c: the eases that took a share of the way a frame, made exact at every frame rate.
 *
 * An ease written `x += (want - x) * Math.min(1, dt * c)`, or `* S` with S a share a frame, takes S = c / 60 of what is
 * left over a sixtieth of a second, and the fewer frames a second has the more of a second's way it takes: it is the
 * explicit Euler step of a first-order lag (at c = 10 the share is 0.333 at 30 frames a second and 0.069 at 144, where
 * the lag itself takes 0.306 and 0.073, so a settle differed by up to a fifth between 30 and 240). The exact step leaves
 * 1 - S of what is left over every sixtieth of a second, whatever the frames, so over a frame of dt seconds it takes
 *
 *     k = -Math.expm1(Math.log1p(-S) * (dt * 60))
 *
 * written with that grouping, out in place at every site and never through a call (a number handed back by a
 * call the compiler leaves out is a number made: `docs/lessons/movement.md`). At dt = 1/60, `dt * 60` is exactly 1 and
 * `expm1` undoes `log1p` to the bit for every share the game uses, so each ease is the old one at 60 frames a second by
 * Object.is (`frameEase.test.ts`); a stored rate a second, `1 - Math.exp(-r * dt)`, is not (an ulp off for most of them).
 * S stays the very number it was, a share at 60 frames a second, so no feel number moves.
 */

/**
 * The lowest the log of a share is taken, for a share a dial or a stat can carry to 1 (a snap): `Math.log1p(-1)` is
 * -Infinity, which a frame of no time multiplies into NaN. With this the ease still snaps at every frame rate over any
 * time at all, and moves nothing over none. A share under 1 is never near it.
 */
export const SNAP_LOG = -Number.MAX_VALUE;
