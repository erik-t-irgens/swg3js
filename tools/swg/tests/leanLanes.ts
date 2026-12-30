// The march's and the map's lanes that changed since the older commits the tests hold the clouds' numbers to, left out of both by name
// by the tests that compare to the bit. The march's own rules: gone whole, the hashed jitter's t4, the surface walk's t6 and l14, the
// straddle's t10, and t15 (the approach's three lanes, then the fine walk's reach, "everywhere"); written no longer (each left at its
// first value), the surface walk's least step, t7.w; `blueNoise` and `jitterStart`, t8.zw; `growSearch`, t11.z (written anew, below);
// the approach's t16.y
// and pl4.z (`nearBand`); the walked jitter's distance pl5.x (`holdFrom`). A frame's lane, never a dial's: tr.z, the walked jitter's
// golden phase in the older commits and the far steps' phase now (`writeFarPhase`, by the frame's count, held by `cloud2016.test.ts`),
// worked from each frame's own count, so it stays out of these comparisons; and t11.w, the cabin wave's inside reach, written each
// frame from where the camera stands (`cloudCabin.test.ts`). His march: gone whole, the lens's
// steps and the fine walk's search (t7), the sun's glow (t8), the held jitter's distance, the clear map's stride and the fine step in
// cloud (t12) and the walk's allowance (t16); written no longer, the far step (t1.x), the clear growth (t2.x), the grow share (t0.w),
// the walk's empties and thin cloud (t13.xy) and the held smoothing and the walk's depth (t14.yzw); and written anew, his march's
// numbers in the near step's and the near reach's lanes (t0.y, t0.z), his fade's k in the most growth's (t2.w) and his exit, 0.001
// (t1.w), each held by its own test (`cloud2016.test.ts`), and the near sample offset's two dials, the tile's turn of its start shares
// in the steps' lane no program read (t0.x, `tileShift`, a share) and the steady samples' reach in `growSearch`'s (t11.z, `steadyNear`,
// a length, held to the scale by `cloudScale.test.ts`' `LEN`), each held to its own dial by `cloud2016.test.ts` and
// `cloudJump.test.ts`; and the density's count of the cover over the tops, `growOverTops`' t11.y, written no longer with the count
// that read it (`cloudBands.test.ts`). The steps the march reads, st.xy, written by `writeWayInto` alone (the tier's own steps
// `writeReachInto` wrote there first were overwritten before any read): left out where a test's frame runs no way (`leanAligned`'s
// `way`). Every other lane is held by its name, so a lane moved or dropped by mistake still shows.
//
// The profile's density, which drew a layer whose every type was alto or cirro, is out of every program, and with it the numbers only it
// read: gone whole, the curl's turn (l1), the anvil's window (l6), the composite's clock (t5), the noise's mips (t13), its own dials
// (pl1, pl5), the composite's tile and means (pn, pm), the shape's and the composite's frames (off, poff) and each type's curves
// (ptypes); written no longer, the anvil's reach (l9.y), its own dials' other lanes (pl0.yzw, pl2.x, pl4.y), the footprint's lane the
// trace's size wrote (t14.x) and the cut's flag of a high layer (rv.z); and written anew, t14.x, with the near fog's reach since the
// clouds' rebuild's wave 6b (a length, held to the scale by `cloudScale.test.ts`' `LEN` and to its own value by `cloud2016.test.ts`
// and `cloudJump.test.ts`); the map's ten dials of its third slice (the tune's floats 60 to 69, written by nothing); the map twin's
// texel fields only its third slice read (its rank bands, the highest cone's apex, hash and seam, the group, the span, the grade, the
// scale and the high flag); each type's anvil, billows and erosion in the types' layout (its
// lanes p0.w, p1.y and p1.z, written nought: no program reads them); and the stack's s6.w, its high flag, packed nought for every layer
// now (a base's one is read as that nought, so the storms' mark in the same lane, minus one, is still compared).
//
// The droplets' light (15 December) changed the light's lanes: l2.xyz and l13.x carry the droplets' fit, a writer the older commits
// did not have (their two lobes' three dials stood in l2.xyz, and l13.x was free), held to the fit to the bit by `cloudMarch.test.ts`
// and `cloudJump.test.ts`. The octaves' light and phase (l3.yz) kept their writer and only their starts moved (0.55 and 0.6 to his 0.7
// and 0.4), so they stay in the comparisons, the tree's look held at the older commit's starts while both write (`leanStartsHeld`).
//
// The moon wave (20 December) added the night body's lit part: seven records `u.lp[0]` to `u.lp[6]`, written each frame by
// `writeLitFrame` from the air's frame (the night body, its way to its star, its size and the sun's height), a writer the older commits
// did not have, read by the march alone where its gate (`lp[0].w`) is open: left out of both by name, held by `cloudLitPhase.test.ts`.
//
// Wave 7 (21 December) added the light's far part: its strength (l4.x), the two-stream curve's A, C and D (l5.x, l5.z, l5.w), the light
// under decks' gain (l7.w) and the deck's sky light's gain and C' (l12.y, l12.z), written each frame by `writeDials` from
// `farLightInto`, a writer the older commits did not have (each lane free there, at its first value): left out of both by name, held to
// the dials, the droplets' fit and the light's way by `cloudFar.test.ts`.
//
// Wave 7c (21 December) added the deep light's gain ("Deep light" times the light's held height over pi) in l13.z, written each frame by
// `writeDials` from the same `farLightInto`, free in the older commits (at its first value): left out of both by name, held to its dial
// and the light's way by `cloudFar.test.ts`.
//
// The high clouds are drawn as one flat sheet of ice now, so the march lets a layer of ice types alone go. The older
// commits' numbers are read as they are with that layer let go, never left out (`iceLetGo`): its mark in s6.w, one, the bands packed anew by
// the tree's own `packBands` from the older commit's own stack and tops, and its reach, nought, with no height of its own in the march's
// `rch`. Every other lane of the layer (its heights, its cover, its mix, its drift) is still the older commit's to the bit.
//
// The inner glow with the sun ahead is one dial now, `innerGlow`, in the lane its strength had (l7.z); the older commits' share of it stood
// in pl4.w, written no longer. Their two are read as the product their shader made of them (`glowOfTwo`), never left out.
//
// Not a test of its own: `cloudScale.test.ts`, `cloudGroundScale.test.ts`, `cloudStorms.test.ts`, `cloudStormAnchor.test.ts`,
// `cloudStormLife.test.ts`, `cloudStormSlice.test.ts`, `cloudWay.test.ts`, `cloudJump.test.ts`, `shapeProof.test.ts` and
// `cloudFar.test.ts` import it.

import { BAND_UNDER, CLOUD_BAND_FLOATS, CLOUD_STACK_FLOATS, packBands } from '../../../src/sky/clouds/cloudLayers.ts';

const GONE_WHOLE = /^u\.(t4|t6|l14|t10|t15|t7|t8|t12|t16)\./;
const NOT_WRITTEN: ReadonlySet<string> = new Set(['u.t11.y', 'u.t11.z', 'u.pl4.z', 'u.pl4.w','u.pl5.x', 'u.t0.y', 'u.t0.z', 'u.t0.w', 'u.t1.x', 'u.t1.w', 'u.t2.x', 'u.t2.w', 'u.t13.x', 'u.t13.y', 'u.t14.y', 'u.t14.z', 'u.t14.w', 'u.t0.x']);
/**
 * The lanes each frame works from its own count (the far steps' phase) or its own place (the cabin wave's inside reach, t11.w, from the
 * frame's `insideReach`: nought outside every hull and building), never compared between two frames.
 */
const FRAME_LANES: ReadonlySet<string> = new Set(['u.tr.z', 'u.t11.w']);
/** The moon wave's records of the night body's lit part (`writeLitFrame`), a writer the older commits did not have. */
export const MOON_LANES = /^u\.lp\[\d+\]\./;
/** The border of the clouds that are walked (`writeBorderInto`), a writer the older commits did not have; that none asked leaves the march as it was is `cloudBorder.test.ts`'. */
export const BORDER_LANES = /^u\.bd\[\d+\]\./;
/** The steps the march reads, written by `writeWayInto` alone. */
const WAY_LANES: ReadonlySet<string> = new Set(['u.st.x', 'u.st.y']);
/** The light's lanes the droplets' fit writes, a writer the older commits did not have (l2.xyz, l13.x). */
export const DROPLET_LANES: ReadonlySet<string> = new Set(['u.l2.x', 'u.l2.y', 'u.l2.z', 'u.l13.x']);
/** Wave 7's lanes of the light's far part (`farLightInto`'s, written by `writeDials`), a writer the older commits did not have. */
export const FAR_LANES: ReadonlySet<string> = new Set(['u.l4.x', 'u.l5.x', 'u.l5.z', 'u.l5.w', 'u.l7.w', 'u.l12.y', 'u.l12.z']);
/** Wave 7c's lane of the deep light's gain (`farLightInto`'s `deep`, written by `writeDials`), a writer the older commits did not have. */
export const DEEP_LANES: ReadonlySet<string> = new Set(['u.l13.z']);
/** The look's dials whose starts the droplets' light moved, their lanes' writer unchanged (l3.yz). */
const MOVED_STARTS = ['octaveLight', 'octavePhase'] as const;

/**
 * Sets the tree's look (`now`, its `CLOUD_LOOK`) to the older commit's starts (`then`'s) of the dials the droplets' light moved, so
 * the lanes they write are compared with that commit's to the bit; answers the function that puts today's back.
 */
export function leanStartsHeld(now: Record<string, number>, then: Record<string, number>): () => void {
  const today = MOVED_STARTS.map((k) => now[k]);
  for (const k of MOVED_STARTS) now[k] = then[k];
  return (): void => MOVED_STARTS.forEach((k, i) => (now[k] = today[i]));
}
/** The profile's density's: the march's lanes gone whole, and those written no longer. */
const LAYERS_GONE = /^u\.(l1|l6|t5|t13|pl1|pl5|pn|pm)\.|^u\.(off|poff|ptypes)\[\d+\]\./;
const LAYERS_NOT_WRITTEN: ReadonlySet<string> = new Set(['u.l9.y', 'u.pl0.y', 'u.pl0.z', 'u.pl0.w', 'u.pl2.x', 'u.pl4.y', 'u.t14.x', 'r.rv.z']);
/** ...the map's tune lanes of ours' third slice, by their float (`packMapTune`'s 60 to 69), under any prefix the tests give the tune. */
const LAYERS_TUNE = /(^|\.)tune\[(6\d)\]$/;
/** ...and the map twin's texel fields only ours' third slice read (the tests' texel lists name a field bare). */
const LAYERS_TEXEL: ReadonlySet<string> = new Set(['heapBand', 'sheetBand', 'apexA', 'hashA', 'seam', 'group', 'span', 'grade', 'scale', 'high']);
/** ...and the types' layout's float, under any prefix the tests give it (a type's 12 floats, `CLOUD_TYPE_VEC4` 3). */
const TYPES_FLOAT = /(^|\.)types\[(\d+)\]$/;
const TYPE_FLOATS = 12;

/** Whether a float of the types' layout is one no program reads, written nought: a type's anvil (p0.w), billows (p1.y) and erosion (p1.z). */
export function typeLaneUnread(k: number): boolean {
  const i = k % TYPE_FLOATS;
  return i === 3 || i === 5 || i === 6;
}

/** Whether a lane (its name in the tests' `u.<vector>.<lane>` form) is one dropped since the older commits, or a frame's own. */
export function leanDropped(name: string): boolean {
  const t = TYPES_FLOAT.exec(name);
  if (t && typeLaneUnread(Number(t[2]))) return true;
  return GONE_WHOLE.test(name) || NOT_WRITTEN.has(name) || FRAME_LANES.has(name) || DROPLET_LANES.has(name) || FAR_LANES.has(name) || DEEP_LANES.has(name) || MOON_LANES.test(name) || BORDER_LANES.test(name) || LAYERS_GONE.test(name) || LAYERS_NOT_WRITTEN.has(name) || LAYERS_TUNE.test(name) || LAYERS_TEXEL.has(name);
}

/** The stack's s6.w by its float (a layer's 40 floats, `CLOUD_LAYER_VEC4` 10, its 28th), under any prefix the tests give the stack. */
const STACK_FLOAT = /(^|\.)stack\[(\d+)\]$/;
const LAYER_FLOATS = 40;
const S6W = 27;

/** A march's reach of a layer by its lane (`u.rch[i].x`). */
const REACH_X = /^(.*rch\[\d+\]\.)x$/;
/**
 * An older commit's list as it is with the layer this tree's sheet of ice draws let go of the march, that layer found by this tree's own
 * numbers (its mark in the stack, its reach of nought in the march's uniforms). Each number is what the older commit's own would be, so a lane
 * wrong in this tree still differs.
 */
function iceLetGo(now: readonly [string, number][], base: [string, number][]): [string, number][] {
  let at: Map<string, number> | null = null;
  const set = (k: string, v: number): void => {
    at ??= new Map(base.map(([name], i) => [name, i]));
    const i = at.get(k);
    if (i !== undefined) base[i] = [k, v];
  };
  for (const [k, v] of now) {
    const r = v === 0 ? REACH_X.exec(k) : null;
    if (r) {
      set(k, 0);
      set(`${r[1]}z`, 1e9);
      set(`${r[1]}w`, -1e9);
      continue;
    }
    const m = v === 1 ? STACK_FLOAT.exec(k) : null;
    if (!m || Number(m[2]) % LAYER_FLOATS !== S6W) continue;
    set(k, 1);
    const pre = k.slice(0, k.length - `stack[${m[2]}]`.length);
    const of = new Map(base);
    const count = of.get(`${pre}count`);
    if (count === undefined || !of.has(`${pre}bands[0]`)) continue;
    const stack = new Float32Array(CLOUD_STACK_FLOATS).map((_, i) => of.get(`${pre}stack[${i}]`)!);
    const tops = Float64Array.from({ length: count }, (_, i) => of.get(`${pre}bandTop[${i}]`)!);
    const bands = new Float32Array(CLOUD_BAND_FLOATS);
    const underWas = BAND_UNDER[0];
    BAND_UNDER[0] = of.get('feed.under') ?? 0;
    const n = packBands(stack, count, bands, tops);
    BAND_UNDER[0] = underWas;
    bands.forEach((b, i) => set(`${pre}bands[${i}]`, b));
    set(`${pre}nBands`, n);
    set(`${pre}frame[1]`, n);
  }
  return base;
}

/** An older commit's list with its inner glow's strength (l7.z) times its share (pl4.w), as its shader took the two; a list with no share is itself. */
export function glowOfTwo(base: [string, number][]): [string, number][] {
  const share = base.find(([k]) => k === 'u.pl4.w');
  return share ? base.map(([k, v]): [string, number] => (k === 'u.l7.z' ? [k, v * share[1]] : [k, v])) : base;
}

/**
 * The two lists of the march's numbers (this tree's and an older commit's, each `[name, value]` in order) with the dropped lanes above
 * taken out of both, so the rest compare in order, the base's high flag of a layer (s6.w at one) read as the nought this tree packs, and the
 * layer this tree's sheet of ice draws let go of the base's march too (`iceLetGo`).
 * A name the older list has and this one lacks that is not a dropped lane is kept, so the comparison still says it. The steps the march
 * reads (st.xy) are left out too unless `way` says this tree's frame ran `writeWayInto`, their one writer now.
 */
export function leanAligned(now: [string, number][], base: [string, number][], { way = false }: { way?: boolean } = {}): [[string, number][], [string, number][]] {
  const out = (k: string): boolean => leanDropped(k) || (!way && WAY_LANES.has(k));
  const b = glowOfTwo(base).filter(([k]) => !out(k)).map(([k, v]): [string, number] => {
    const m = v === 1 ? STACK_FLOAT.exec(k) : null;
    return m && Number(m[2]) % LAYER_FLOATS === S6W ? [k, 0] : [k, v];
  });
  return [now.filter(([k]) => !out(k)), iceLetGo(now, b)];
}
