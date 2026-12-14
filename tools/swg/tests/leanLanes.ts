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
// of the cover over the tops, `growOverTops`' t11.y, written no longer with the count that read it (`cloudBands.test.ts`). Every other
// lane is held by its name, so a lane moved or dropped by mistake still shows.
//
// The clouds' layers experiment (14 December, `c2016/layers`): ours' profile, which drew a layer whose every type was alto or cirro, is
// out of every program, and with it the numbers only it read: gone whole, the curl's turn (l1), the anvil's window (l6), the
// composite's clock (t5), the noise's mips (t13), ours' own dials (pl1, pl5), the composite's tile and means (pn, pm), the shape's and
// the composite's frames (off, poff) and each type's curves (ptypes); written no longer, the anvil's reach (l9.y), ours' own dials'
// other lanes (pl0.yzw, pl2.x, pl4.y), the footprint's lane the trace's size wrote (t14.x) and the cut's flag of a high layer (rv.z);
// the map's ten dials of ours' third slice (the tune's floats 60 to 69, written by nothing); the map twin's texel fields only ours' third
// slice read (its rank bands, the highest cone's apex, hash and seam, the group, the span, the grade, the scale and the high flag);
// and the stack's s6.w, ours' high flag, packed nought for every layer now (a base's one is read as that nought, so the storms'
// mark in the same lane, minus one, is still compared).
//
// Not a test of its own: `cloudScale.test.ts`, `cloudGroundScale.test.ts`, `cloudStorms.test.ts`, `cloudStormAnchor.test.ts`,
// `cloudStormLife.test.ts`, `cloudStormSlice.test.ts` and `cloudWay.test.ts` import it.

const GONE_WHOLE = /^u\.(t4|t6|l14|t10|t15|t7|t8|t12|t16)\./;
const NOT_WRITTEN: ReadonlySet<string> = new Set(['u.t11.y', 'u.t11.z','u.pl4.z', 'u.pl5.x', 'u.tr.z', 'u.t0.y', 'u.t0.z', 'u.t0.w', 'u.t1.x', 'u.t1.w', 'u.t2.x', 'u.t2.w', 'u.t13.x', 'u.t13.y', 'u.t14.y', 'u.t14.z', 'u.t14.w']);
/** The layers experiment's: the march's lanes gone whole, and those written no longer. */
const LAYERS_GONE = /^u\.(l1|l6|t5|t13|pl1|pl5|pn|pm)\.|^u\.(off|poff|ptypes)\[\d+\]\./;
const LAYERS_NOT_WRITTEN: ReadonlySet<string> = new Set(['u.l9.y', 'u.pl0.y', 'u.pl0.z', 'u.pl0.w', 'u.pl2.x', 'u.pl4.y', 'u.t14.x', 'r.rv.z']);
/** ...the map's tune lanes of ours' third slice, by their float (`packMapTune`'s 60 to 69), under any prefix the tests give the tune. */
const LAYERS_TUNE = /(^|\.)tune\[(6\d)\]$/;
/** ...and the map twin's texel fields only ours' third slice read (the tests' texel lists name a field bare). */
const LAYERS_TEXEL: ReadonlySet<string> = new Set(['heapBand', 'sheetBand', 'apexA', 'hashA', 'seam', 'group', 'span', 'grade', 'scale', 'high']);

/** Whether a lane (its name in the tests' `u.<vector>.<lane>` form) is one the lean round or the layers experiment dropped. */
export function leanDropped(name: string): boolean {
  return GONE_WHOLE.test(name) || NOT_WRITTEN.has(name) || LAYERS_GONE.test(name) || LAYERS_NOT_WRITTEN.has(name) || LAYERS_TUNE.test(name) || LAYERS_TEXEL.has(name);
}

/** The stack's s6.w by its float (a layer's 40 floats, `CLOUD_LAYER_VEC4` 10, its 28th), under any prefix the tests give the stack. */
const STACK_FLOAT = /(^|\.)stack\[(\d+)\]$/;
const LAYER_FLOATS = 40;
const S6W = 27;

/**
 * The two lists of the march's numbers (this tree's and an older commit's, each `[name, value]` in order) with the lean round's and the
 * layers experiment's dropped lanes taken out of both, so the rest compare in order, and the base's high flag of a layer (s6.w at one)
 * read as the nought this branch packs. A name the older list has and this one lacks that is not a dropped lane is kept, so the
 * comparison still says it.
 */
export function leanAligned(now: [string, number][], base: [string, number][]): [[string, number][], [string, number][]] {
  const b = base.filter(([k]) => !leanDropped(k)).map(([k, v]): [string, number] => {
    const m = v === 1 ? STACK_FLOAT.exec(k) : null;
    return m && Number(m[2]) % LAYER_FLOATS === S6W ? [k, 0] : [k, v];
  });
  return [now.filter(([k]) => !leanDropped(k)), b];
}
