// The lean clouds experiment (this branch only): the march's uniform lanes the patches out on this branch wrote, which the tests holding
// the march's uniforms to an older commit's to the bit leave out by name. Round 1: gone whole, the hashed jitter's t4, the surface walk's
// t6 and l14, the straddle's t10, and t15 (the approach's three lanes, then the fine walk's reach, "everywhere", after `lean/1b`); written
// no longer (each left at its first value), the surface walk's least step, t7.w; `blueNoise` and `jitterStart`, t8.zw; `growSearch`,
// t11.z; the approach's t16.y and pl4.z (`nearBand`); the walked jitter's distance pl5.x (`holdFrom`) and its golden phase, tr.z. The 2016
// version (`c2016/2a`): gone whole, the lens's steps and the fine walk's search (t7), the sun's glow (t8), the held jitter's distance, the
// clear map's stride and the fine step in cloud (t12) and the walk's allowance (t16); written no longer, the far step (t1.x), the clear
// growth (t2.x), the grow share (t0.w), the walk's empties and thin cloud (t13.xy) and the held smoothing and the walk's depth (t14.yzw);
// and written anew, his march's numbers in the near step's and the near reach's lanes (t0.y, t0.z), his fade's k in the most growth's
// (t2.w) and his exit, 0.001 (t1.w): each held by its own test (`cloud2016.test.ts`); and after the round's check, the density's count
// of the cover over the tops, `growOverTops`' t11.y, written no longer with the count that read it (`cloudBands.test.ts`). Version 2c:
// the step's share, the shortest and the longest step in t0.y, t0.w and t1.x, and his fade's two lanes (t2.xw) written no longer; held
// by `cloud2016.test.ts`, the lengths at every scale by `cloudScale.test.ts`; and each layer's fade's start (rch[].y) written anew,
// `edgeFade` metres inside its reach in place of the fifth of it, held by `cloudReuse.test.ts` and `shapeProof.test.ts`. Every other
// lane is held by its name, so a lane moved or dropped by mistake still shows.
//
// Not a test of its own: `cloudScale.test.ts`, `cloudGroundScale.test.ts`, `cloudStorms.test.ts`, `cloudStormAnchor.test.ts` and
// `cloudWay.test.ts` import it.

const GONE_WHOLE = /^u\.(t4|t6|l14|t10|t15|t7|t8|t12|t16)\./;
const NOT_WRITTEN: ReadonlySet<string> = new Set(['u.t11.y', 'u.t11.z','u.pl4.z', 'u.pl5.x', 'u.tr.z', 'u.t0.y', 'u.t0.z', 'u.t0.w', 'u.t1.x', 'u.t1.w', 'u.t2.x', 'u.t2.w', 'u.t13.x', 'u.t13.y', 'u.t14.y', 'u.t14.z', 'u.t14.w']);

const EDGE_FADE = /^u\.rch\[\d+\]\.y$/;

/** Whether a lane (its name in the tests' `u.<vector>.<lane>` form) is one the lean round dropped. */
export function leanDropped(name: string): boolean {
  return GONE_WHOLE.test(name) || NOT_WRITTEN.has(name) || EDGE_FADE.test(name);
}

/**
 * The two lists of the march's numbers (this tree's and an older commit's, each `[name, value]` in order) with the lean round's dropped
 * lanes taken out of both, so the rest compare in order. A name the older list has and this one lacks that is not a dropped lane is
 * kept, so the comparison still says it.
 */
export function leanAligned(now: [string, number][], base: [string, number][]): [[string, number][], [string, number][]] {
  return [now.filter(([k]) => !leanDropped(k)), base.filter(([k]) => !leanDropped(k))];
}
