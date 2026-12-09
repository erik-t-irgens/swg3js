// The lean clouds experiment, round 1 (this branch only): the march's uniform lanes the patches out on this branch wrote, which the tests
// holding the march's uniforms to an older commit's to the bit leave out by name. Gone whole: the hashed jitter's t4, the surface walk's t6
// and l14, the straddle's t10, and t15 (the approach's three lanes, then the fine walk's reach, "everywhere", after `lean/1b`). Written
// no longer (each left at its first value): the surface walk's least step, t7.w; `blueNoise` and `jitterStart`, t8.zw; `growSearch`,
// t11.z; the approach's t16.y and pl4.z (`nearBand`); the walked jitter's distance pl5.x (`holdFrom`) and its golden phase, tr.z. Every other lane is held by its name, so a lane moved or dropped by mistake still shows.
//
// Not a test of its own: `cloudScale.test.ts`, `cloudGroundScale.test.ts`, `cloudStorms.test.ts` and `cloudStormAnchor.test.ts` import it.

const GONE_WHOLE = /^u\.(t4|t6|l14|t10|t15)\./;
const NOT_WRITTEN: ReadonlySet<string> = new Set(['u.t7.w', 'u.t8.z', 'u.t8.w', 'u.t11.z', 'u.t16.y', 'u.pl4.z', 'u.pl5.x', 'u.tr.z']);

/** Whether a lane (its name in the tests' `u.<vector>.<lane>` form) is one the lean round dropped. */
export function leanDropped(name: string): boolean {
  return GONE_WHOLE.test(name) || NOT_WRITTEN.has(name);
}

/**
 * The two lists of the march's numbers (this tree's and an older commit's, each `[name, value]` in order) with the lean round's dropped
 * lanes taken out of both, so the rest compare in order. A name the older list has and this one lacks that is not a dropped lane is
 * kept, so the comparison still says it.
 */
export function leanAligned(now: [string, number][], base: [string, number][]): [[string, number][], [string, number][]] {
  return [now.filter(([k]) => !leanDropped(k)), base.filter(([k]) => !leanDropped(k))];
}
