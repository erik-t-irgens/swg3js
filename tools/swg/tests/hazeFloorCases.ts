// The haze volume's march (`src/sky/air/airTables.ts`, `makeGraphs`' haze sum) run under node from the game's own lines, as
// `tslRun.ts` runs a graph maker's lines (the testing lessons: run the pinned lines, never a copy of the sum). Node builds no graph,
// so the lines are taken out of the source by what they start with and run over a stand-in of TSL's values (`HV`, below), in doubles
// or with every operation rounded to a single float; the loops the compute's `Loop`s make are this module's, every sum inside them
// the source's. Only the type marks are taken off the arrow functions.
//
// The cases take the source text as an argument, so a test may put a fault in a line and see it told.
//
// What a column marches here: its ray (`cellWay`, over the camera's turn and its projection's inverse, as `Tables.frame` writes them
// from three's camera), each slice's beginning and steps (`sliceSteps`), the sample, its height and the medium (`airAlong`), the
// three both of the haze's programs share, and what gets through (`Tr`), stored as the volume's share through (the store's
// `Tr.x.add(Tr.y).add(Tr.z).div(3)`, in a half float as the volume keeps it). The light is not run here (the twin's `viewRadiance`
// holds it, `hazeFloor.test.ts`), but for the two slow tables' places at a height (`tablePlaces`). The read is `hazeAt`'s own body, with
// the reading across the screen (`screenRead`) and the slices' law (`deepAt`) it goes by, over the card's linear filter.
//
// Plain type stripping.
import * as THREE from 'three';
import { stripTypeScriptTypes } from 'node:module';
import { SHAFT_FROM_M, lawNodes, nearSliceAt } from '../../../src/sky/air/airShafts.ts';
import { smoothRead } from '../../../src/sky/air/hazeRead.ts';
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
    const b = typeof o === 'number' ? [this.r(o)] : o.n;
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
  get a(): HV {
    return this.pick([3]);
  }
  get xy(): HV {
    return this.pick([0, 1]);
  }
  get xyz(): HV {
    return this.pick([0, 1, 2]);
  }
  get rgb(): HV {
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
    log: (a: HV) => a.each(Math.log),
    floor: (a: HV) => a.each(Math.floor),
    mix: (a: HV | number, b: HV | number, f: HV) => lift(a).mul(lift(1).sub(f)).add(lift(b).mul(f)),
    normalize: (a: HV) => {
      const l = a.length().v;
      return a.each((x) => fround(x / l));
    },
    select: (c: HV, a: HV | number, b: HV | number) => {
      if (c.n.length !== 1) throw new Error('hazeFloorCases: a select over a flag of more than one component');
      return lift(c.n[0] !== 0 ? a : b);
    },
  };
}

/** `src` with CRLF made LF. */
const lf = (s: string): string => s.replace(/\r\n/g, '\n');

/** Out of `src`: the bodies of the haze's two computes (its cells' light and its sum, each from its `Fn(() => {` to its `.compute(`), what both share with the two readers of the slow tables by height, the medium's helpers and the volume's read (the smooth reading, the slices' law and `hazeAt`'s body, each whole). */
export function hazeTexts(src: string): { light: string; body: string; shared: string; medium: string; smokeAt: string; unitToTexel: string; read: string } {
  const t = lf(src);
  const l = t.indexOf('const hazeLight = Fn(() => {');
  const a = t.indexOf('const hazeSum = Fn(() => {');
  const b = t.indexOf('})().compute(', a);
  if (l < 0 || a < l || b < 0) throw new Error("hazeFloorCases: not the haze's two computes in the source");
  const r0 = t.lastIndexOf('const airDeep = top.sub(bottom);', l);
  if (r0 < 0) throw new Error("hazeFloorCases: no reads of the slow tables by height before the haze's computes");
  const m0 = t.indexOf('// ---------------------------------------------------------------- the medium');
  const m1 = t.indexOf('const unitToTexel', m0);
  if (m0 < 0 || m1 < 0) throw new Error("hazeFloorCases: no medium's helpers in the source");
  /** The text from `from`, which stands once, to the end `to` of its block, both kept. */
  const block = (from: string, to: string): string => {
    const i = t.indexOf(from);
    if (i < 0 || t.indexOf(from, i + 1) >= 0) throw new Error(`hazeFloorCases: ${i < 0 ? 'no' : 'more than one'} ${JSON.stringify(from)}`);
    return t.slice(i, t.indexOf(to, i) + to.length);
  };
  const read = `${block('  const smoothly = (', ';\n')}\n${block('  const either = (', '\n  };')}\n${block('  const deepAt = (', '\n  };')}\n${block('  const screenRead = (', ';\n')}\nconst reads = {\n${block('    hazeAt(ndc: Any, distanceM: Any, shafts?: boolean): Any {', '\n    },')}\n};\nreturn reads.hazeAt;`;
  return { light: t.slice(l, t.indexOf('})().compute(', l)), body: t.slice(a, b), shared: t.slice(r0, l), medium: t.slice(m0, m1), smokeAt: tslLines(t, ['const smokeAt = (h: Any): Any =>']), unitToTexel: tslLines(t, ['const unitToTexel =']), read };
}

/** Script text with the type marks of an arrow function's arguments and answer taken off. */
const untyped = (s: string): string => s.replace(/\): \{[^}\n]*\} =>/g, ') =>').replace(/:\s*(?:Any|number)\b/g, '');

/** The lines of `body` holding each of `starts`, each found exactly once, in order. */
function linesOf(body: string, starts: string[]): string {
  const out: string[] = [];
  for (const s of starts) {
    const at = body.indexOf(s);
    if (at < 0 || body.indexOf(s, at + 1) >= 0) throw new Error(`hazeFloorCases: ${at < 0 ? 'no' : 'more than one'} line holding ${JSON.stringify(s)}`);
    out.push(body.slice(body.lastIndexOf('\n', at) + 1, body.indexOf('\n', at)).trim());
  }
  return out.join('\n');
}

/** What the march reads that the cases set: the record (the game's `F` index), the volume's size, the camera. */
export interface MarchIn {
  /** The air's record (`AirRecord`) and its field index (`airParams.ts`' `F`). */
  rec: ArrayLike<number>;
  F: Record<string, number>;
  /** `AIR_UNITS` (the glow's scale, for `writeRecord`'s line) and the reach (`HAZE_REACH_M`). */
  units: { scene: number };
  reachM: number;
  /** The volume's size (`HAZE_SIZES`' row), its sub-steps (`HAZE_SUB`) and the slow tables' sizes (`AIR_SIZES`). */
  size: { width: number; height: number; depth: number };
  sub: number;
  tables: { transmittance: { width: number; height: number }; multiScatter: { width: number; height: number } };
  /** The camera's own height over the datum (m), its turn and its projection's inverse (three's matrices, `Tables.frame`'s). */
  heightM: number;
  camTurn: THREE.Matrix4;
  projInv: THREE.Matrix4;
  single: boolean;
}

/** A column's march: its ray (a unit way in the world's axes) and every step's middle (km along the ray) and its sample's height (km). */
export interface Trace {
  d: number[];
  steps: { tm: number; h: number }[];
}

/** The program the cases run: made once a source and a set of numbers, then asked for cells. */
export interface MarchProgram {
  /** Each slice's share through (the store's mean of the three channels, as a half float) for cell (ix, iy), into `out`. */
  column(ix: number, iy: number, out: number[]): void;
  trace(ix: number, iy: number): Trace;
  /** `hazeAt`'s read at a screen place and a distance (m): the share through, filtered over the cells and the slices. */
  read(ndcX: number, ndcY: number, distanceM: number): number;
  /** Where the two slow tables are read for a sample at height `h` (km) under a light at the zenith cosine `mu`: the transmittance's place (null with the planet between) and the multiple scattering's. */
  tablePlaces(h: number, mu: number): { through: number[] | null; round: number[] };
}

export function marchProgram(src: string, I: MarchIn): MarchProgram {
  const T = hazeTexts(src);
  const M = makers(I.single);
  const S = I.single;
  const sc = (x: number): HV => new HV([x], S);
  // The uniforms as `Tables.writeRecord` writes them from the record (its own body run over three's vectors), and the haze's own as
  // `sizeHaze` and `writeFrame` do: the volume's columns, rows and slices, and the camera's own height.
  const U: Any = { record: I.rec, u0: new THREE.Vector4(), u1: new THREE.Vector4(), u2: new THREE.Vector4(), u3: new THREE.Vector4(), u4: new THREE.Vector4(), u5: new THREE.Vector3(), u6: new THREE.Vector4(), u7: new THREE.Vector4(), u8: new THREE.Vector4() };
  const wr = lf(src);
  const w0 = wr.indexOf('private writeRecord(): void {');
  const w1 = wr.indexOf('\n  }\n', w0);
  if (w0 < 0 || w1 < 0) throw new Error('hazeFloorCases: no writeRecord in the source');
  new Function('F', 'AIR_UNITS', wr.slice(wr.indexOf('{', w0) + 1, w1)).call(U, I.F, I.units);
  const v4 = (v: THREE.Vector4): HV => new HV([v.x, v.y, v.z, v.w], S);
  const u0 = v4(U.u0);
  const u1 = v4(U.u1);
  const u2 = v4(U.u2);
  const u3 = v4(U.u3);
  const u6 = v4(U.u6);
  const u7 = v4(U.u7);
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
    mieTint: new HV([U.u5.x, U.u5.y, U.u5.z], S),
    smokeE: u6.xyz,
    smokeC: u6.w,
    smokeS: u7.xyz,
    smokeW: u7.w,
    hz: new HV([I.size.width, I.size.height, I.size.depth, I.heightM / 1000], S),
    HAZE_SUB: I.sub,
    reachKm: I.reachM / 1000,
    projInv: new HM(I.projInv.elements, S),
    camTurn: new HM(I.camTurn.elements, S),
    // The two slow tables' pictures stood in for by the place they are read at.
    T: {},
    TW: I.tables.transmittance.width,
    TH: I.tables.transmittance.height,
    MW: I.tables.multiScatter.width,
    MH: I.tables.multiScatter.height,
    texture: (_: Any, at: HV) => ({ level: () => ({ rgb: at }) }),
  };
  // The medium's helpers, `smokeAt`, the two readers by height and what the haze's two programs share, defined by their own text.
  const helperNames = ['densities', 'extinction', 'smokeAt', 'airDeep', 'throughAt', 'roundAt', 'cellWay', 'sliceSteps', 'airAlong'];
  Object.assign(env, new Function(...Object.keys(env), `${untyped(T.medium)}\n${untyped(T.smokeAt)}\n${untyped(T.unitToTexel)}\n${untyped(T.shared)}\nreturn { ${helperNames.join(', ')} };`)(...Object.values(env)));
  const B = T.body;
  const cellLines = linesOf(B, ['const d = cellWay(ix, iy);', "toVar('airHzT')"]);
  const sliceLines = linesOf(B, ['const { from, dt } = sliceSteps(i);', "toVar('airHzDeep')"]);
  const stepLines = linesOf(B, ["toVar('airHTm')", 'const { sigma } = airAlong(d, tm);', 'depth.addAssign(sigma.mul(dt));']);
  const endLines = linesOf(B, ['Tr.mulAssign(exp(depth.negate()));']);
  const storeExpr = 'Tr.x.add(Tr.y).add(Tr.z).div(3)';
  const storing = lf(src).slice(lf(src).indexOf('  const keepSlice = ('), lf(src).indexOf('  const hazeSum = Fn('));
  if (!storing.includes(storeExpr) || !B.includes('keepSlice(ix, iy, i, L, Tr, by);')) throw new Error("hazeFloorCases: the store's share through is not the three channels' mean");
  // The lines as functions: the column's (its ray), a slice's (its beginning and its step's length), a step's and a slice's end's.
  const names = Object.keys(env);
  const cellFn = new Function(...names, 'ix', 'iy', `${cellLines}\nreturn { d, Tr };`);
  const sliceFn = new Function(...names, 'i', `${sliceLines}\nreturn { from, dt, depth };`);
  const stepFn = new Function(...names, 'k', 'd', 'depth', 'from', 'dt', `${stepLines}\nreturn { tm, h: airAlong(d, tm).h };`);
  const endFn = new Function(...names, 'Tr', 'depth', endLines);
  const storeFn = new Function('Tr', `return ${storeExpr};`);
  const vals = Object.values(env);
  const march = (ix: number, iy: number, out: number[] | null, trace: Trace | null): void => {
    const c = cellFn(...vals, sc(ix), sc(iy));
    if (trace) trace.d = c.d.n.slice();
    const Tr: HV = c.Tr;
    for (let i = 0; i < I.size.depth; i++) {
      const s = sliceFn(...vals, sc(i));
      for (let k = 0; k < I.sub; k++) {
        const st = stepFn(...vals, sc(k), c.d, s.depth, s.from, s.dt);
        if (trace) trace.steps.push({ tm: st.tm.v, h: st.h.v });
      }
      endFn(...vals, Tr, s.depth);
      if (out) out[i] = THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat((storeFn(Tr) as HV).v));
    }
  };
  // `hazeAt`'s read, its own lines over the volume laid as the cells are (no light shafts), each picture read by the card's linear filter
  // (texel centres at (i + 0.5) / n, clamped at every edge) over the cells (each its ray's column) and the slices.
  const cache = new Map<number, number[]>();
  const columnOf = (ix: number, iy: number): number[] => {
    const key = iy * 4096 + ix;
    let c = cache.get(key);
    if (!c) {
      c = new Array<number>(I.size.depth).fill(0);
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
  const filtered = (q: HV): HV => {
    const [x0, x1, fx] = lin(q.n[0], I.size.width);
    const [y0, y1, fy] = lin(q.n[1], I.size.height);
    const [z0, z1, fz] = lin(q.n[2], I.size.depth);
    const at = (ix: number, iy: number): number => {
      const c = columnOf(ix, iy);
      return c[z0] + (c[z1] - c[z0]) * fz;
    };
    const a = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * fx;
    const b = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * fx;
    return new HV([0, 0, 0, a + (b - a) * fy], S);
  };
  const near = new HV([0, 0.5, 320, 6.5], S);
  const volumeSize = new HV([I.size.width, I.size.height, I.size.depth, (0.5 / I.size.depth) ** 2 * I.reachM], S);
  const readEnv: Record<string, Any> = { ...M, TSL: M, smoothRead, near, hz: env.hz, volumeSize, HAZE_REACH_M: I.reachM, LAW: lawNodes(M), nearSliceAt, SHAFT_FROM_M, storeK: sc(1), t: { keepVolumeNode: (x: Any) => x, volumeNow: null }, texture3D: (_: Any, q: HV) => ({ level: () => filtered(q) }) };
  const hazeAt = new Function(...Object.keys(readEnv), `${stripTypeScriptTypes(`function g() {\n${T.read}\n}`)}\nreturn g();`)(...Object.values(readEnv)) as (ndc: HV, distanceM: HV) => HV;
  return {
    column(ix, iy, out) {
      march(ix, iy, out, null);
    },
    trace(ix, iy) {
      const t: Trace = { d: [], steps: [] };
      march(ix, iy, null, t);
      return t;
    },
    read(ndcX, ndcY, distanceM) {
      return hazeAt(new HV([ndcX, ndcY], S), new HV([distanceM], S)).w.v;
    },
    tablePlaces(h, mu) {
      const t = env.throughAt(sc(h), sc(mu)) as HV;
      return { through: t.n.length === 3 ? null : t.n.slice(), round: (env.roundAt(sc(h), sc(mu)) as HV).n.slice() };
    },
  };
}

/** The game's modules the cases read. */
export interface FloorMods {
  worldRecord: (id: string) => Float64Array;
  setVisibility: (rec: Float64Array, km: number) => void;
  F: Record<string, number>;
  AIR_UNITS: { scene: number };
  AIR_SIZES: MarchIn['tables'];
  HAZE_REACH_M: number;
  HAZE_SUB: number;
  viewRadiance: (...a: Any[]) => void;
  AirLights: new () => Any;
  buildDepthTable: (rec: Float64Array, out: Float64Array) => void;
  buildPsiTable: (rec: Float64Array, depth: Float64Array, out: Float64Array) => void;
  DEPTH_FLOATS: number;
  PSI_FLOATS: number;
}

/** The march's input for a camera at `heightM`, pitched and rolled, over a volume of a size. */
export function marchIn(m: FloorMods, rec: Float64Array, size: MarchIn['size'], heightM: number, pitchDeg: number, rollDeg: number, single: boolean): { I: MarchIn; cam: ReturnType<typeof cameraOf> } {
  const cam = cameraOf(pitchDeg, rollDeg);
  return { I: { rec, F: m.F, units: m.AIR_UNITS, reachM: m.HAZE_REACH_M, size, sub: m.HAZE_SUB, tables: m.AIR_SIZES, heightM, camTurn: cam.camTurn, projInv: cam.projInv, single }, cam };
}

/** The twin's sky march (`viewRadiance` without `pastGround`) over Naboo at 40 km, 63 rays: three suns; up, level and into the ground; to the top and stopped short. */
export function twinSkyNumbers(m: FloorMods): number[] {
  const rec = m.worldRecord('naboo');
  m.setVisibility(rec, 40);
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
