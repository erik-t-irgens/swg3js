// Clouds step A, P2's map gate (debugging's alone, `__debug.clouds({ mapProbe })`; 14 December): the rules the map's probe works by, over
// numbers only, so the node suites run them as the card's probe runs them (`cloudMapGpu.ts`' `probeBefore` and `probeAfter`). With the
// empty-air jump on, the map writes its rings and the storm slice through its gathering twins; 2b writes them through its plain computes,
// whose text the program-text gate holds to 2b's. Nothing compared the texels the twins write with the plain computes' until this: at each
// dispatch the probe is asked for, the rows each compute writes are laid with one poison, 2b's plain computes run at the frame's numbers and
// every picture they write is read back, the same rows are laid with a second poison, the twins run as the frame dispatches them and are read
// back again, and the two are held byte for byte, in the rows written (a texel left unwritten either way shows its own poison there, so it
// is apart) and in the rest (which neither may touch). Nothing here is called in a frame that asks for no probe.

/** The rings and slices a probe holds (the storm slice is laid on the far ring's texels). */
export type ProbeRing = 'near' | 'far';
export type ProbeSlice = 'first' | 'third' | 'storm one' | 'storm two' | 'storm life';

/**
 * The poisons, a texel's bytes laid before 2b's computes (`a`) and before the twins (`b`): RGBA8's four bytes, and for the storm slice's half
 * floats a NaN in every lane with a payload no compute writes (a compute's NaN is the card's own, never these).
 */
export const PROBE_POISON8: Readonly<Record<'a' | 'b', readonly number[]>> = { a: [0x5a, 0xa5, 0x3c, 0xc3], b: [0xa5, 0x5a, 0xc3, 0x3c] };
export const PROBE_POISON16: Readonly<Record<'a' | 'b', number>> = { a: 0x7d5a, b: 0x7da5 };

/** One texel of poison `which` for a picture of `bpt` bytes a texel (4, RGBA8; 8, four half floats, little-endian as the card lays them). */
export function probePoisonTexel(bpt: number, which: 'a' | 'b'): Uint8Array {
  const out = new Uint8Array(bpt);
  if (bpt === 4) out.set(PROBE_POISON8[which]);
  else if (bpt === 8) {
    const h = PROBE_POISON16[which];
    for (let c = 0; c < 4; c++) {
      out[c * 2] = h & 0xff;
      out[c * 2 + 1] = h >> 8;
    }
  } else throw new Error(`the probe has no poison for ${bpt} bytes a texel`);
  return out;
}

/** `bytes` filled with poison `which`, texel after texel. */
export function probePoisonFill(bytes: Uint8Array, bpt: number, which: 'a' | 'b'): Uint8Array {
  const t = probePoisonTexel(bpt, which);
  if (bytes.length % bpt !== 0) throw new Error(`${bytes.length} bytes are not whole texels of ${bpt}`);
  for (let k = 0; k < bytes.length; k += bpt) bytes.set(t, k);
  return bytes;
}

/**
 * The rows a ring's compute (or the storm slice's, on the far ring's rows) writes at one dispatch, marked in `rows` (one a row): every row
 * where the dispatch is whole, else every `parts`-th from the turn's remainder, as the computes take them (`j = jp * parts + int(extra.w) mod
 * parts`, the turn a float32 of the uniform). Answers how many.
 */
export function probeRowsInto(rows: Uint8Array, full: boolean, turn: number, parts: number): number {
  const n = rows.length;
  rows.fill(0);
  if (full || parts <= 1) {
    rows.fill(1);
    return n;
  }
  const r = ((Math.trunc(Math.fround(turn)) % parts) + parts) % parts;
  let k = 0;
  for (let j = r; j < n; j += parts) {
    rows[j] = 1;
    k++;
  }
  return k;
}

/**
 * The layers a compute writes: those under the stack's count (`int(extra.z)`: a float32, cut toward nought) whose flag is over a half as a
 * float32 (the rings' the layer's count, `stack[l * CLOUD_LAYER_VEC4 + 1].w`; the storm slice's its storm flag, `sU[l * 2 + 1].z`), the
 * card's own tests.
 */
export function probeLayersOf(count: number, flags: readonly number[]): number[] {
  const n = Math.min(flags.length, Math.trunc(Math.fround(count)));
  const out: number[] = [];
  for (let l = 0; l < n; l++) if (Math.fround(flags[l]) > 0.5) out.push(l);
  return out;
}

/** A texel apart: where it stands in the picture's storage (wrapped, as the ring keeps it) and its bytes each way. */
export interface ProbeTexel {
  i: number;
  j: number;
  a: number[];
  b: number[];
}

/** One picture's page held after 2b's computes (`a`) and after the twins (`b`). */
export interface ProbeCompare {
  /** Rows written by this dispatch's computes, compared. */
  rows: number;
  /** Bytes of those rows compared, and apart. */
  bytes: number;
  apart: number;
  texelsApart: number;
  first: ProbeTexel | null;
  /** Texels of the rows written still holding 2b's poison after 2b's computes, and the twins' after the twins (both are apart besides). */
  unwrittenA: number;
  unwrittenB: number;
  /** Bytes of the rows not written, compared, and apart: neither way may touch them. */
  outBytes: number;
  outApart: number;
  outFirst: ProbeTexel | null;
}

/** `a` and `b` (a page of `n` by `n` texels of `bpt` bytes, read back) held byte for byte, the rows `rows` marks as written and the rest. */
export function probeCompare(a: Uint8Array, b: Uint8Array, n: number, bpt: number, rows: Uint8Array, pa: Uint8Array, pb: Uint8Array): ProbeCompare {
  const rowBytes = n * bpt;
  if (a.length < n * rowBytes || b.length < n * rowBytes) throw new Error(`a read-back holds ${a.length} and ${b.length} bytes, not ${n * rowBytes}`);
  if (rows.length !== n) throw new Error(`${rows.length} rows marked for a page of ${n}`);
  const c: ProbeCompare = { rows: 0, bytes: 0, apart: 0, texelsApart: 0, first: null, unwrittenA: 0, unwrittenB: 0, outBytes: 0, outApart: 0, outFirst: null };
  const texel = (at: number, i: number, j: number): ProbeTexel => ({ i, j, a: Array.from(a.subarray(at, at + bpt)), b: Array.from(b.subarray(at, at + bpt)) });
  for (let j = 0; j < n; j++) {
    const written = rows[j] === 1;
    if (written) c.rows++;
    const r0 = j * rowBytes;
    for (let i = 0; i < n; i++) {
      const t0 = r0 + i * bpt;
      let d = 0;
      let isA = true;
      let isB = true;
      for (let k = 0; k < bpt; k++) {
        const x = a[t0 + k];
        const y = b[t0 + k];
        if (x !== y) d++;
        if (x !== pa[k]) isA = false;
        if (y !== pb[k]) isB = false;
      }
      if (written) {
        c.bytes += bpt;
        c.apart += d;
        if (d > 0) {
          c.texelsApart++;
          if (c.first === null) c.first = texel(t0, i, j);
        }
        if (isA) c.unwrittenA++;
        if (isB) c.unwrittenB++;
      } else {
        c.outBytes += bpt;
        c.outApart += d;
        if (d > 0 && c.outFirst === null) c.outFirst = texel(t0, i, j);
      }
    }
  }
  return c;
}

/** One picture's page a probe reads: which ring, slice and layer, the picture's name, the page read, its size and bytes a texel. */
export interface ProbeTarget {
  ring: ProbeRing;
  slice: ProbeSlice;
  target: string;
  layer: number;
  page: number;
  n: number;
  bpt: number;
}

/** Where a texel was found apart: the probe's dispatch, whole or a part, its turn. */
export type ProbeTexelAt = ProbeTexel & { dispatch: number; full: boolean; turn: number };

/** A page's comparisons over every dispatch probed, and the rows compared in whole dispatches and in parts. */
export interface ProbeTally extends ProbeTarget {
  dispatches: number;
  bytes: number;
  apart: number;
  texelsApart: number;
  outBytes: number;
  outApart: number;
  unwrittenA: number;
  unwrittenB: number;
  first: ProbeTexelAt | null;
  outFirst: ProbeTexelAt | null;
  wholeRows: Uint8Array;
  partRows: Uint8Array;
}

/** A page's comparison at one dispatch added to its tally (made at its first). */
export function probeTallyInto(tallies: Map<string, ProbeTally>, t: ProbeTarget, rows: Uint8Array, full: boolean, dispatch: number, turn: number, c: ProbeCompare): ProbeTally {
  const key = `${t.ring}|${t.slice}|${t.layer}`;
  let s = tallies.get(key);
  if (!s) {
    // (The target's own fields alone: a read's picture and its promises stay out of the record.)
    s = { ring: t.ring, slice: t.slice, target: t.target, layer: t.layer, page: t.page, n: t.n, bpt: t.bpt, dispatches: 0, bytes: 0, apart: 0, texelsApart: 0, outBytes: 0, outApart: 0, unwrittenA: 0, unwrittenB: 0, first: null, outFirst: null, wholeRows: new Uint8Array(t.n), partRows: new Uint8Array(t.n) };
    tallies.set(key, s);
  }
  s.dispatches++;
  s.bytes += c.bytes;
  s.apart += c.apart;
  s.texelsApart += c.texelsApart;
  s.outBytes += c.outBytes;
  s.outApart += c.outApart;
  s.unwrittenA += c.unwrittenA;
  s.unwrittenB += c.unwrittenB;
  if (s.first === null && c.first !== null) s.first = { ...c.first, dispatch, full, turn };
  if (s.outFirst === null && c.outFirst !== null) s.outFirst = { ...c.outFirst, dispatch, full, turn };
  const into = full ? s.wholeRows : s.partRows;
  for (let j = 0; j < t.n; j++) if (rows[j] === 1) into[j] = 1;
  return s;
}

/** One dispatch probed: whole or a part (and whether the frame asked for it whole: the jump's schedule against 2b's), its turn, what it wrote. */
export interface ProbeDispatch {
  dispatch: number;
  full: boolean;
  fullAsked: boolean;
  turn: number;
  storms: boolean;
  layers: number[];
  stormLayers: number[];
  nearRows: number;
  farRows: number;
  reads: number;
  error?: string;
}

/** A probe's record: what it was asked, what it saw, and its tallies. */
export interface ProbeState {
  most: number;
  probed: number;
  /** Dispatches while the probe stood that did not gather (the jump off: no twin ran, nothing to hold). */
  skipped: number;
  wholes: number;
  /** The part turns probed (a bit each). */
  turns: number;
  dispatches: ProbeDispatch[];
  tallies: Map<string, ProbeTally>;
  errors: string[];
}

export function newProbeState(most: number): ProbeState {
  return { most, probed: 0, skipped: 0, wholes: 0, turns: 0, dispatches: [], tallies: new Map(), errors: [] };
}

/** Whether a probe has seen enough: a whole dispatch and every part turn (`parts` of them), or `most` dispatches. */
export function probeEnough(S: ProbeState, parts: number): boolean {
  return S.probed >= S.most || (S.wholes > 0 && S.turns === (1 << parts) - 1);
}

const rowsSet = (r: Uint8Array): number => {
  let k = 0;
  for (let j = 0; j < r.length; j++) k += r[j];
  return k;
};

/**
 * A probe's answer (plain JSON): every page held (per ring, slice and layer, the picture's name, the bytes compared and apart in the rows
 * written, the bytes compared and apart in the rest, the texels left unwritten either way, the rows compared in whole dispatches and in
 * parts, the first texel apart), every dispatch probed, and the words: `same` (no byte apart anywhere, no error), `complete` (every page's
 * every row compared in a whole dispatch and in a part), the pages short of it, the dispatches whose whole was not the frame's ask.
 */
export function probeAnswer(S: ProbeState, why: string, parts: number): Record<string, unknown> {
  const targets = [...S.tallies.values()].map((t) => ({
    ring: t.ring,
    slice: t.slice,
    target: t.target,
    layer: t.layer,
    page: t.page,
    size: t.n,
    dispatches: t.dispatches,
    bytesCompared: t.bytes,
    bytesApart: t.apart,
    texelsApart: t.texelsApart,
    outsideBytes: t.outBytes,
    outsideApart: t.outApart,
    unwritten2b: t.unwrittenA,
    unwrittenTwin: t.unwrittenB,
    rows: t.n,
    rowsWhole: rowsSet(t.wholeRows),
    rowsParts: rowsSet(t.partRows),
    first: t.first,
    outsideFirst: t.outFirst,
  }));
  let bytes = 0;
  let apart = 0;
  let outBytes = 0;
  let outApart = 0;
  for (const t of targets) {
    bytes += t.bytesCompared;
    apart += t.bytesApart;
    outBytes += t.outsideBytes;
    outApart += t.outsideApart;
  }
  const incomplete = targets.filter((t) => t.rowsWhole < t.rows || t.rowsParts < t.rows).map((t) => ({ ring: t.ring, slice: t.slice, layer: t.layer, rows: t.rows, rowsWhole: t.rowsWhole, rowsParts: t.rowsParts }));
  const turnsSeen: number[] = [];
  for (let k = 0; k < parts; k++) if (S.turns & (1 << k)) turnsSeen.push(k);
  const failed = S.dispatches.filter((d) => d.error !== undefined).length;
  return {
    mapProbe: why,
    most: S.most,
    probed: S.probed,
    notGathering: S.skipped,
    wholes: S.wholes,
    turnsSeen,
    bytesCompared: bytes,
    bytesApart: apart,
    outsideBytes: outBytes,
    outsideApart: outApart,
    same: apart === 0 && outApart === 0 && S.errors.length === 0 && failed === 0 && targets.length > 0,
    complete: targets.length > 0 && incomplete.length === 0,
    incomplete,
    scheduleApart: S.dispatches.filter((d) => d.full !== d.fullAsked).map((d) => d.dispatch),
    errors: S.errors,
    targets,
    // (In the order dispatched: each dispatch's comparisons land when its reads do.)
    dispatches: [...S.dispatches].sort((x, y) => x.dispatch - y.dispatch),
  };
}
