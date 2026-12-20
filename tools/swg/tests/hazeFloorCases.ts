// The haze floor (19 December): the haze volume's march (`src/sky/air/airTables.ts`, `makeGraphs`' haze compute) run under node
// from the game's own lines, as `tslRun.ts` runs a graph maker's lines (the testing lessons: run the pinned lines, never a copy of
// the sum). Node builds no graph, so the lines are taken out of the source by what they start with and run over a stand-in of TSL's
// values (`HV`, below), in doubles or with every operation rounded to a single float; the loops the compute's `Loop`s make are this
// module's, every sum inside them the source's. Only the type marks (`: Any`) are taken off the medium's arrow functions.
//
// The cases take the source text as an argument, so the same cases run over the code before the change (a scratch script hands
// them the pristine archive's `airTables.ts`, recording the numbers' hash: smallFixes1's way) and over the code now.
//
// What a cell marches here: its ray (the compute's `ndc`, `vp`, `vdir`, `d`, over the camera's turn and its projection's inverse,
// as `Tables.frame` writes them from three's camera), the camera's radius and the ray's cut (`r`, `len`), each slice's end and
// sub-steps (`w`, `slice`, `from`, `e1`, `dt`, `tm`), the sample and the floor's lift (`p`, `p.mulAssign`, `rr`), the medium
// (`densities`, `smokeAt`, `extinction`, `sigma`) and what gets through (`Tr`), stored as the volume's share through (the store's
// `Tr.x.add(Tr.y).add(Tr.z).div(3)`, in a half float as the volume keeps it). The light is not run here (the twin's
// `viewRadiance` holds it, `hazeFloor.test.ts`). The read is `hazeAt`'s (`w = sqrt(clamp(d / reach, 0, 1))`) through the card's
// linear filter over the cells' centres and the slices.
//
// Plain type stripping.
import * as THREE from 'three';
import { tslLines } from './tslRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A value of the stand-in: a scalar or a vector (its numbers in `n`); a comparison's answer is a flag of one component (1 or 0). */
export class HV {
  n: number[];
  readonly single: boolean;
  constructor(n: number[], single: boolean) {
    this.n = single ? n.map(Math.fround) : n.slice();
    this.single = single;
  }
  private r(x: number): number {
    return this.single ? Math.fround(x) : x;
  }
  op(o: HV | number, f: (a: number, b: number) => number): HV {
    const b = typeof o === 'number' ? [o] : o.n;
    const a = this.n;
    const size = a.length === 1 ? b.length : a.length;
    if (a.length !== 1 && b.length !== 1 && a.length !== b.length) throw new Error(`hazeFloorCases: a ${a.length}-vector with a ${b.length}-vector`);
    const out: number[] = [];
    for (let i = 0; i < size; i++) out.push(this.r(f(a[a.length === 1 ? 0 : i], b[b.length === 1 ? 0 : i])));
    return new HV(out, this.single);
  }
  each(f: (a: number) => number): HV {
    return new HV(this.n.map((a) => this.r(f(a))), this.single);
  }
  mul(o: HV | number): HV {
    return this.op(o, (a, b) => a * b);
  }
  add(o: HV | number): HV {
    return this.op(o, (a, b) => a + b);
  }
  sub(o: HV | number): HV {
    return this.op(o, (a, b) => a - b);
  }
  div(o: HV | number): HV {
    return this.op(o, (a, b) => a / b);
  }
  negate(): HV {
    return this.each((a) => -a);
  }
  greaterThan(o: HV | number): HV {
    return this.op(o, (a, b) => (a > b ? 1 : 0));
  }
  greaterThanEqual(o: HV | number): HV {
    return this.op(o, (a, b) => (a >= b ? 1 : 0));
  }
  lessThan(o: HV | number): HV {
    return this.op(o, (a, b) => (a < b ? 1 : 0));
  }
  and(o: HV | number): HV {
    return this.op(o, (a, b) => (a !== 0 && b !== 0 ? 1 : 0));
  }
  /** Its length (a vector's), rounded once as a card's `length` is taken here. */
  length(): HV {
    let s = 0;
    for (const a of this.n) s = this.r(s + this.r(a * a));
    return new HV([this.r(Math.sqrt(s))], this.single);
  }
  pick(at: number[]): HV {
    for (const i of at) if (i >= this.n.length) throw new Error(`hazeFloorCases: component ${i} of a ${this.n.length}-vector`);
    return new HV(at.map((i) => this.n[i]), this.single);
  }
  get x(): HV {
    return this.pick([0]);
  }
  get y(): HV {
    return this.pick([1]);
  }
  get z(): HV {
    return this.pick([2]);
  }
  get w(): HV {
    return this.pick([3]);
  }
  get xyz(): HV {
    return this.pick([0, 1, 2]);
  }
  /** A variable of the value now (a copy: a later `assign` to what it was made from does not reach it). */
  toVar(): HV {
    return new HV(this.n, this.single);
  }
  assign(o: HV): void {
    this.n = o.n.slice();
  }
  mulAssign(o: HV | number): void {
    this.n = this.mul(o).n;
  }
  addAssign(o: HV | number): void {
    this.n = this.add(o).n;
  }
  /** Its one number (a scalar's). */
  get v(): number {
    if (this.n.length !== 1) throw new Error(`hazeFloorCases: a ${this.n.length}-vector read as a number`);
    return this.n[0];
  }
}

/** A 4 by 4 matrix of the stand-in over three's elements (column by column, as three uploads a `Matrix4`). */
class HM {
  readonly e: number[];
  readonly single: boolean;
  constructor(e: ArrayLike<number>, single: boolean) {
    this.e = Array.from(e);
    this.single = single;
  }
  mul(v: HV): HV {
    const e = this.e;
    const r = (x: number): number => (this.single ? Math.fround(x) : x);
    const out: number[] = [];
    for (let row = 0; row < 4; row++) {
      let s = 0;
      for (let c = 0; c < 4; c++) s = r(s + r(e[c * 4 + row] * v.n[c]));
      out.push(s);
    }
    return new HV(out, this.single);
  }
}

/** The makers and functions the compute's lines call, in doubles or single floats. */
function makers(single: boolean): Record<string, Any> {
  const lift = (a: HV | number): HV => (typeof a === 'number' ? new HV([a], single) : a);
  const sized =
    (size: number) =>
    (...args: (HV | number)[]): HV => {
      const n: number[] = [];
      for (const a of args) n.push(...lift(a).n);
      if (n.length === 1) return new HV(new Array<number>(size).fill(n[0]), single);
      if (n.length !== size) throw new Error(`hazeFloorCases: a ${size}-vector made of ${n.length} numbers`);
      return new HV(n, single);
    };
  const fround = (x: number): number => (single ? Math.fround(x) : x);
  return {
    float: sized(1),
    vec2: sized(2),
    vec3: sized(3),
    vec4: sized(4),
    max: (a: HV | number, b: HV | number) => lift(a).op(b, Math.max),
    min: (a: HV | number, b: HV | number) => lift(a).op(b, Math.min),
    clamp: (a: HV | number, lo: HV | number, hi: HV | number) => lift(a).op(lo, Math.max).op(hi, Math.min),
    exp: (a: HV) => a.each(Math.exp),
    abs: (a: HV) => a.each(Math.abs),
    sqrt: (a: HV) => a.each(Math.sqrt),
    normalize: (a: HV) => {
      const l = a.length().v;
      return a.each((x) => fround(x / l));
    },
    // A select of one flag over whole values (every flag here is one every thread of the compute reads alike, or one number's).
    select: (c: HV, a: HV | number, b: HV | number) => {
      if (c.n.length !== 1) throw new Error('hazeFloorCases: a select over a flag of more than one component');
      return lift(c.n[0] !== 0 ? a : b);
    },
  };
}

/** `src` with CRLF made LF. */
const lf = (s: string): string => s.replace(/\r\n/g, '\n');

/** The haze compute's body (between `const haze = Fn(() => {` and its `.compute(`), and the medium's helpers' text, out of `src`. */
export function hazeTexts(src: string): { body: string; medium: string; smokeAt: string; read: string } {
  const t = lf(src);
  const a = t.indexOf('const haze = Fn(() => {');
  const b = t.indexOf('})().compute(', a);
  if (a < 0 || b < 0) throw new Error('hazeFloorCases: no haze compute in the source');
  const m0 = t.indexOf('// ---------------------------------------------------------------- the medium');
  const m1 = t.indexOf('const unitToTexel', m0);
  if (m0 < 0 || m1 < 0) throw new Error("hazeFloorCases: no medium's helpers in the source");
  const read = tslLines(t, ['const w = sqrt(clamp(distanceM.div(HAZE_REACH_M), 0, 1));']);
  return { body: t.slice(a, b), medium: t.slice(m0, m1), smokeAt: tslLines(t, ['const smokeAt = (h: Any): Any =>']), read };
}

/** Script text with the type marks of an arrow function's arguments and answer taken off. */
const untyped = (s: string): string => s.replace(/:\s*Any\b/g, '');

/** The lines of `body` holding each of `starts` that it holds (each at most once), in order; `need` those it must hold. */
function linesOf(body: string, starts: string[], need: string[]): string {
  const out: string[] = [];
  for (const s of starts) {
    const at = body.indexOf(s);
    if (at < 0) {
      if (need.includes(s)) throw new Error(`hazeFloorCases: no line holding ${JSON.stringify(s)}`);
      continue;
    }
    if (body.indexOf(s, at + 1) >= 0) throw new Error(`hazeFloorCases: more than one line holding ${JSON.stringify(s)}`);
    out.push(body.slice(body.lastIndexOf('\n', at) + 1, body.indexOf('\n', at)).trim());
  }
  return out.join('\n');
}

/** What the march reads that the cases set: the record (the game's `F` index), the dials' numbers, the camera. */
export interface MarchIn {
  /** The air's record (`AirRecord`) and its field index (`airParams.ts`' `F`). */
  rec: ArrayLike<number>;
  F: Record<string, number>;
  /** `AIR_UNITS` (the glow's scale, for `writeRecord`'s line) and the reach (`HAZE_REACH_M`). */
  units: { scene: number };
  reachM: number;
  /** `hazeTestInto`'s numbers (columns, rows, slices, sub-steps, the ndc steps, the four taps, the switch). */
  grid: { cols: number; rows: number; slices: number; sub: number; stepX: number; stepY: number; blur: number; oldFloor: number };
  /** The camera's own height over the datum (m), its turn and its projection's inverse (three's matrices, `Tables.frame`'s). */
  heightM: number;
  camTurn: THREE.Matrix4;
  projInv: THREE.Matrix4;
  single: boolean;
}

/** The program the cases run: made once a source and a set of numbers, then asked for cells. */
export interface MarchProgram {
  /** Each slice's share through (the store's mean of the three channels, as a half float) for cell (ix, iy), into `out`. */
  column(ix: number, iy: number, out: number[]): void;
  /** Every number the cell's march made along the way (the cut, each step's end, length, middle, radius and what gets through). */
  trace(ix: number, iy: number): number[];
  /** `hazeAt`'s read at a screen place and a distance (m): the share through, filtered over the cells and the slices. */
  read(ndcX: number, ndcY: number, distanceM: number): number;
  /** Whether the source's march held the floor's lift and its switch. */
  floorLines: boolean;
}

export function marchProgram(src: string, I: MarchIn): MarchProgram {
  const T = hazeTexts(src);
  const M = makers(I.single);
  const S = I.single;
  const sc = (x: number): HV => new HV([x], S);
  // The uniforms as `Tables.writeRecord` writes them from the record (its own body run over three's vectors) and `frame` the
  // camera's: `uView.x` the held height (`writeFrame`'s rule), `uHazeFoot` the view's tangents and the camera's own height,
  // `uHazeGrid` and `uHazeStep` the dials' numbers (`applyHazeTest`'s).
  const U: Any = { record: I.rec, u0: new THREE.Vector4(), u1: new THREE.Vector4(), u2: new THREE.Vector4(), u3: new THREE.Vector4(), u4: new THREE.Vector4(), u5: new THREE.Vector3(), u6: new THREE.Vector4(), u7: new THREE.Vector4(), u8: new THREE.Vector4() };
  const wr = lf(src);
  const w0 = wr.indexOf('private writeRecord(): void {');
  const w1 = wr.indexOf('\n  }\n', w0);
  if (w0 < 0 || w1 < 0) throw new Error('hazeFloorCases: no writeRecord in the source');
  new Function('F', 'AIR_UNITS', wr.slice(wr.indexOf('{', w0) + 1, w1)).call(U, I.F, I.units);
  const v4 = (v: THREE.Vector4): HV => new HV([v.x, v.y, v.z, v.w], S);
  const v3 = (v: THREE.Vector3 | THREE.Vector4): HV => new HV([v.x, v.y, v.z], S);
  const u0 = v4(U.u0);
  const u1 = v4(U.u1);
  const u2 = v4(U.u2);
  const u3 = v4(U.u3);
  const u6 = v4(U.u6);
  const u7 = v4(U.u7);
  const hKm = I.heightM / 1000;
  const env: Record<string, Any> = {
    ...M,
    bottom: u0.x,
    top: u0.y,
    rayH: u0.z,
    mieH: u0.w,
    rayS: u1.xyz,
    mieS: u1.w,
    ozA: u2.xyz,
    mieA: u2.w,
    ozC: u3.x,
    ozW: u3.y,
    mieTint: v3(U.u5),
    smokeE: u6.xyz,
    smokeC: u6.w,
    smokeS: u7.xyz,
    smokeW: u7.w,
    heightKm: sc(hKm > 0.001 ? hKm : 0.001),
    hzGrid: new HV([I.grid.cols, I.grid.rows, I.grid.slices, I.grid.sub], S),
    hzStep: new HV([I.grid.stepX, I.grid.stepY, I.grid.blur, I.grid.oldFloor], S),
    hzFoot: new HV([I.projInv.elements[0], I.projInv.elements[5], hKm, 0.5], S),
    reachKm: I.reachM / 1000,
    projInv: new HM(I.projInv.elements, S),
    camTurn: new HM(I.camTurn.elements, S),
  };
  // The medium's helpers (`densities`, `extinction`, `hitsGround`, `toTop`, `toGround`, `rayLength`) and `smokeAt`, defined by
  // their own text.
  const helperNames = ['densities', 'extinction', 'hitsGround', 'toTop', 'toGround', 'rayLength', 'smokeAt'];
  const helpers = new Function(...Object.keys(env), `${untyped(T.medium)}\n${untyped(T.smokeAt)}\nreturn { ${helperNames.join(', ')} };`)(...Object.values(env));
  Object.assign(env, helpers);
  const B = T.body;
  const cellLines = linesOf(B, ['const ndc = vec2(', 'const vp = projInv.mul(', 'const vdir = normalize(', "toVar('airHzD')", "toVar('airHzR')", "toVar('airHzLen')", "toVar('airHzPrev')", "toVar('airHzT')", 'const slices = hzGrid.z;', 'const sub = hzGrid.w;'], ['const ndc = vec2(', "toVar('airHzR')", "toVar('airHzLen')"]);
  const sliceLines = linesOf(B, ['const w = float(i).add(0.5).div(slices);', "toVar('airHzSlice')", "toVar('airHzFrom')"], ["toVar('airHzSlice')"]);
  const lift = 'p.mulAssign(select(';
  const floorLines = B.includes(lift);
  const stepLines = linesOf(B, ["toVar('airHE')", "toVar('airHDt')", "toVar('airHTm')", "toVar('airHP')", lift, "toVar('airHR')", "toVar('airHM')", "toVar('airHDS')", "toVar('airHSig')", 'Tr.mulAssign(exp(sigma.negate().mul(dt)));', 'prev.assign(e1);'], ["toVar('airHE')", "toVar('airHP')", "toVar('airHR')", "toVar('airHSig')", 'Tr.mulAssign(exp(sigma.negate().mul(dt)));']);
  const storeExpr = 'Tr.x.add(Tr.y).add(Tr.z).div(3)';
  if (!B.includes(storeExpr)) throw new Error("hazeFloorCases: the store's share through is not the three channels' mean");
  // The lines as functions: the cell's (its ray, radius, cut and start), a slice's (its end and start) and a step's.
  const names = Object.keys(env);
  const cellFn = new Function(...names, 'ix', 'iy', `${cellLines}\nreturn { d, r, len, prev, Tr, slices, sub };`);
  const sliceFn = new Function(...names, 'i', 'len', 'prev', 'slices', `${sliceLines}\nreturn { slice, from };`);
  const stepFn = new Function(...names, 'k', 'd', 'r', 'prev', 'Tr', 'from', 'slice', 'sub', `${stepLines}\nreturn { e1, dt, tm, rr };`);
  const storeFn = new Function('Tr', `return ${storeExpr};`);
  const vals = Object.values(env);
  const march = (ix: number, iy: number, out: number[] | null, trace: number[] | null): void => {
    const c = cellFn(...vals, sc(ix), sc(iy));
    if (trace) trace.push(...c.d.n, c.r.v, c.len.v);
    const prev: HV = c.prev;
    const Tr: HV = c.Tr;
    const slices = Math.round(c.slices.v);
    const sub = Math.round(c.sub.v);
    for (let i = 0; i < slices; i++) {
      const s = sliceFn(...vals, sc(i), c.len, prev, c.slices);
      for (let k = 0; k < sub; k++) {
        const st = stepFn(...vals, sc(k), c.d, c.r, prev, Tr, s.from, s.slice, c.sub);
        if (trace) trace.push(st.e1.v, st.dt.v, st.tm.v, st.rr.v, ...Tr.n);
      }
      const a = (storeFn(Tr) as HV).v;
      if (out) out[i] = THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(a));
      if (trace) trace.push(a);
    }
  };
  // `hazeAt`'s read: its distance's place along the slices by the source's own line, then the card's linear filter (texel
  // centres at (i + 0.5) / n, clamped at every edge) over the cells (each its ray's column) and the slices.
  const readFn = new Function('sqrt', 'clamp', 'distanceM', 'HAZE_REACH_M', `${T.read}\nreturn w;`);
  const cache = new Map<number, number[]>();
  const columnOf = (ix: number, iy: number): number[] => {
    const key = iy * 4096 + ix;
    let c = cache.get(key);
    if (!c) {
      c = new Array<number>(I.grid.slices).fill(0);
      march(ix, iy, c, null);
      cache.set(key, c);
    }
    return c;
  };
  const lin = (t: number, n: number): [number, number, number] => {
    let x = t * n - 0.5;
    if (x < 0) x = 0;
    if (x > n - 1) x = n - 1;
    const i0 = Math.floor(x);
    const i1 = i0 + 1 < n ? i0 + 1 : i0;
    return [i0, i1, x - i0];
  };
  return {
    floorLines,
    column(ix, iy, out) {
      march(ix, iy, out, null);
    },
    trace(ix, iy) {
      const t: number[] = [];
      march(ix, iy, null, t);
      return t;
    },
    read(ndcX, ndcY, distanceM) {
      const w = (readFn(M.sqrt, M.clamp, new HV([distanceM], S), I.reachM) as HV).v;
      const [x0, x1, fx] = lin(ndcX * 0.5 + 0.5, I.grid.cols);
      const [y0, y1, fy] = lin(ndcY * 0.5 + 0.5, I.grid.rows);
      const [z0, z1, fz] = lin(w, I.grid.slices);
      const at = (ix: number, iy: number): number => {
        const c = columnOf(ix, iy);
        return c[z0] + (c[z1] - c[z0]) * fz;
      };
      const a = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * fx;
      const b = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * fx;
      return a + (b - a) * fy;
    },
  };
}

/** The game's modules the cases read (the test's own, or a pristine archive's in the record of the code before). */
export interface FloorMods {
  worldRecord: (id: string) => Float64Array;
  setVisibility: (rec: Float64Array, km: number) => void;
  F: Record<string, number>;
  AIR_UNITS: { scene: number };
  HAZE_REACH_M: number;
  hazeTestInto: (out: Any) => void;
  viewRadiance: (...a: Any[]) => void;
  AirLights: new () => Any;
  buildDepthTable: (rec: Float64Array, out: Float64Array) => void;
  buildPsiTable: (rec: Float64Array, depth: Float64Array, out: Float64Array) => void;
  DEPTH_FLOATS: number;
  PSI_FLOATS: number;
}

/** Naboo's record at 40 km (the account's), and the march's input for a camera at `heightM`, pitched and rolled, the switch put. */
export function marchIn(m: FloorMods, rec: Float64Array, heightM: number, pitchDeg: number, rollDeg: number, oldFloor: number, single: boolean): { I: MarchIn; cam: ReturnType<typeof cameraOf> } {
  const cam = cameraOf(pitchDeg, rollDeg);
  const grid = { cols: 0, rows: 0, slices: 0, sub: 0, stepX: 0, stepY: 0, blur: 0, oldFloor: 0 };
  m.hazeTestInto(grid);
  grid.oldFloor = oldFloor;
  return { I: { rec, F: m.F, units: m.AIR_UNITS, reachM: m.HAZE_REACH_M, grid, heightM, camTurn: cam.camTurn, projInv: cam.projInv, single }, cam };
}
export function nabooRecord(m: FloorMods): Float64Array {
  const rec = m.worldRecord('naboo');
  m.setVisibility(rec, 40);
  return rec;
}

/**
 * The march's every number over three cameras (eye height level, 60 m pitched down, 150 m under the datum rolled) and 11 cells
 * each (down the middle column across the horizon, and a few across): each cell's ray, radius and cut, and every step's end,
 * length, middle, radius and what gets through, and each slice's share through. With the switch on the code now must give the
 * code before's numbers (whose march reads no switch).
 */
export function traceNumbers(src: string, m: FloorMods, oldFloor: number, single: boolean): number[] {
  const rec = nabooRecord(m);
  const nums: number[] = [];
  for (const [h, pitch, roll] of [[5, 0, 0], [60, -4, 0], [-150, 0, 10]] as const) {
    const p = marchProgram(src, marchIn(m, rec, h, pitch, roll, oldFloor, single).I);
    for (const [ix, iy] of [[16, 0], [16, 8], [16, 14], [16, 15], [16, 16], [16, 17], [16, 24], [16, 31], [0, 15], [31, 16], [5, 13]]) nums.push(...p.trace(ix, iy));
  }
  return nums;
}

/** The twin's sky march (`viewRadiance` without `pastGround`) over 63 rays: three suns; up, level and into the ground; to the top and stopped short. */
export function twinSkyNumbers(m: FloorMods): number[] {
  const rec = nabooRecord(m);
  const depth = new Float64Array(m.DEPTH_FLOATS);
  m.buildDepthTable(rec, depth);
  const psi = new Float64Array(m.PSI_FLOATS);
  m.buildPsiTable(rec, depth, psi);
  const L = new m.AirLights();
  const DEG = Math.PI / 180;
  const o = new Float64Array(3);
  const t3 = new Float64Array(3);
  const nums: number[] = [];
  const R = rec[m.F.bottom];
  for (const sun of [40, 5, -3]) {
    L.count = 1;
    L.dir[0] = Math.cos(sun * DEG);
    L.dir[1] = Math.sin(sun * DEG);
    L.dir[2] = 0;
    L.top[0] = L.top[1] = L.top[2] = 1;
    L.live[0] = 1;
    for (const el of [60, 10, 1, 0, -1, -5, -30]) {
      for (const maxT of [Infinity, 0.3, 4]) {
        m.viewRadiance(rec, depth, psi, R + 0.005, Math.cos(el * DEG), Math.sin(el * DEG), 0, L, 24, maxT, o, 0, t3);
        nums.push(...o, ...t3);
      }
    }
  }
  return nums;
}

/** The graphs' text (`makeGraphs` to `makeAirTables`) but the haze compute's body. */
export function graphsOutsideHaze(src: string): string {
  const t = lf(src);
  const graphs = t.slice(t.indexOf('function makeGraphs('), t.indexOf('export function makeAirTables('));
  const a = graphs.indexOf('const haze = Fn(() => {');
  const b = graphs.indexOf('})().compute(', a);
  if (a < 0 || b < 0) throw new Error('hazeFloorCases: no haze compute in the graphs');
  return graphs.slice(0, a) + graphs.slice(b);
}

/** A camera (three's) at a pitch and a roll (degrees; yaw 0, looking along -z), 60 degrees tall, 16 by 9: its turn and its projection's inverse as `Tables.frame` takes them. */
export function cameraOf(pitchDeg: number, rollDeg: number): { camera: THREE.PerspectiveCamera; camTurn: THREE.Matrix4; projInv: THREE.Matrix4 } {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100000);
  camera.rotation.set((pitchDeg * Math.PI) / 180, 0, (rollDeg * Math.PI) / 180, 'YXZ');
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  const camTurn = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0), camera.quaternion, new THREE.Vector3(1, 1, 1));
  return { camera, camTurn, projInv: camera.projectionMatrixInverse.clone() };
}

/**
 * A ground point `dk` km off along the yaw `yawDeg` (degrees from -z toward +x) at world height `groundM` (its drop under the
 * curve taken off), seen from a camera at `camM`: its place on the screen (ndc), its distance (m) and its own way (unit, world).
 */
export function groundPoint(camera: THREE.PerspectiveCamera, bottomKm: number, camM: number, groundM: number, dk: number, yawDeg: number): { ndc: [number, number]; distanceM: number; dir: [number, number, number]; onScreen: boolean } {
  const y = (yawDeg * Math.PI) / 180;
  const drop = (dk * dk) / (2 * bottomKm);
  const dx = Math.sin(y) * dk * 1000;
  const dz = -Math.cos(y) * dk * 1000;
  const dy = groundM - drop * 1000 - camM;
  const v = new THREE.Vector3(dx, dy, dz);
  const dist = v.length();
  const p = new THREE.Vector3(dx, dy, dz).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
  return { ndc: [p.x, p.y], distanceM: dist, dir: [dx / dist, dy / dist, dz / dist], onScreen: Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 };
}
