// The clouds' march's own loop lines, walked in node (the cabin wave): a step's length, its lead and the advance, the carry over a gap
// between bands and the ray's end with its last step cut at the scene's surface, taken out of `cloudMarch.ts` word for word (from
// `const far = cs.greaterThanEqual(steps);` to the `swgCloudTm` line, comments out) and run over a stand-in of TSL's nodes, in the
// card's float32 and in doubles, with the operations the graph hands its rules (`JUMP_NODE`, taken out of the march as written) and
// the game's own `steadyShareOf` and `farStepOf`. `cloudCabin.test.ts` and `cloud2016.test.ts` walk their rays by it, so a ray's
// samples there are the march's, never a copy of its loop. Node builds no WGSL, and a name the stand-in lacks throws.
//
// Plain type stripping.
import { readFileSync } from 'node:fs';
import { farStepOf, steadyShareOf } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_LAYER_MAX } from '../../../src/sky/clouds/cloudLayers.ts';

const root = new URL('../../../', import.meta.url);
/** `cloudMarch.ts` as written (line ends made plain). */
export const MARCH_TEXT = readFileSync(new URL('src/sky/clouds/cloudMarch.ts', root), 'utf8').replace(/\r\n/g, '\n');
const graphAt = MARCH_TEXT.indexOf('export function marchGraph(');
/** The march's graph maker's text, and the same with its comments out. */
export const GRAPH_TEXT = MARCH_TEXT.slice(graphAt, MARCH_TEXT.indexOf('\n}\n', graphAt));
export const GRAPH_CODE = GRAPH_TEXT.replace(/\/\/.*$/gm, '');

/** The graph's text (comments out) from the one place `a` stands to the first `b` after it, both kept. */
export function graphSlice(a: string, b: string): string {
  const i = GRAPH_CODE.indexOf(a);
  if (i < 0 || GRAPH_CODE.indexOf(a, i + 1) >= 0) throw new Error(`${i < 0 ? 'no' : 'more than one'} ${JSON.stringify(a)} in the march`);
  const j = GRAPH_CODE.indexOf(b, i);
  if (j < 0) throw new Error(`no ${JSON.stringify(b)} after ${JSON.stringify(a)}`);
  return GRAPH_CODE.slice(i, j + b.length);
}

// ------------------------------------------------------------------------------------------------ the stand-in of TSL's nodes
// A node's numbers (a scalar has one), each operation rounded to a single float as the card rounds it, or kept in doubles; a
// condition's numbers are flags (`and` and `or` join two); `toVar` makes a copy, `assign` and `addAssign` move the variable itself; `If`
// runs its body on a set flag, `Loop` its body for each count until a `Break` in it, and a `Break` outside every `Loop` ends the step
// (a thrown mark the walk catches).
const f = Math.fround;
export class Nd {
  n: number[];
  single: boolean;
  flag: boolean;
  constructor(n: number[], single: boolean, flag: boolean) {
    this.n = single && !flag ? n.map(f) : n.slice();
    this.single = single;
    this.flag = flag;
  }
  op(o: Nd | number, fn: (a: number, b: number) => number): Nd {
    const b = typeof o === 'number' ? [o] : o.n;
    const a = this.n;
    if (a.length !== 1 && b.length !== 1 && a.length !== b.length) throw new Error(`stand-in: a ${a.length}-node with a ${b.length}-node`);
    const out: number[] = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) out.push(fn(a[a.length === 1 ? 0 : i], b[b.length === 1 ? 0 : i]));
    return new Nd(out, this.single, false);
  }
  test(o: Nd | number, fn: (a: number, b: number) => boolean): Nd {
    return new Nd(this.op(o, (a, b) => (fn(a, b) ? 1 : 0)).n, this.single, true);
  }
  add(o: Nd | number): Nd {
    return this.op(o, (a, b) => a + b);
  }
  sub(o: Nd | number): Nd {
    return this.op(o, (a, b) => a - b);
  }
  mul(o: Nd | number): Nd {
    return this.op(o, (a, b) => a * b);
  }
  div(o: Nd | number): Nd {
    return this.op(o, (a, b) => a / b);
  }
  greaterThan(o: Nd | number): Nd {
    return this.test(o, (a, b) => a > b);
  }
  greaterThanEqual(o: Nd | number): Nd {
    return this.test(o, (a, b) => a >= b);
  }
  lessThan(o: Nd | number): Nd {
    return this.test(o, (a, b) => a < b);
  }
  and(o: Nd): Nd {
    if (!this.flag || !o.flag) throw new Error('stand-in: `and` of no flags');
    return new Nd([this.n[0] && o.n[0] ? 1 : 0], this.single, true);
  }
  or(o: Nd): Nd {
    if (!this.flag || !o.flag) throw new Error('stand-in: `or` of no flags');
    return new Nd([this.n[0] || o.n[0] ? 1 : 0], this.single, true);
  }
  part(i: number): Nd {
    if (i >= this.n.length) throw new Error(`stand-in: part ${i} of a ${this.n.length}-node`);
    return new Nd([this.n[i]], this.single, this.flag);
  }
  get x(): Nd {
    return this.part(0);
  }
  get y(): Nd {
    return this.part(1);
  }
  get z(): Nd {
    return this.part(2);
  }
  get w(): Nd {
    return this.part(3);
  }
  toVar(): Nd {
    return new Nd(this.n, this.single, this.flag);
  }
  assign(o: Nd): Nd {
    this.n = o.n.slice();
    this.flag = o.flag;
    return this;
  }
  addAssign(o: Nd | number): Nd {
    this.n = this.add(o).n;
    return this;
  }
}
/** The mark a `Break` throws. */
export const BREAK = { broke: true };
/** The makers the lines may call, in the order a kit hands them. */
export const MAKERS = ['float', 'int', 'floor', 'ceil', 'abs', 'log2', 'exp2', 'min', 'max', 'pow', 'clamp', 'smoothstep', 'mix', 'select', 'ivec2', 'If', 'Loop', 'Break'];
const makersOf = (single: boolean): unknown[] => {
  const lift = (a: Nd | number): Nd => (typeof a === 'number' ? new Nd([a], single, false) : a);
  const each = (fn: (a: number) => number) => (a: Nd | number): Nd => new Nd(lift(a).n.map(fn), single, false);
  const none = (name: string) => (): never => {
    throw new Error(`stand-in: no ${name} here`);
  };
  const m: Record<string, unknown> = {
    float: (a: Nd | number): Nd => {
      const v = lift(a);
      if (v.n.length !== 1) throw new Error('stand-in: a float of a vector');
      return new Nd([v.flag ? (v.n[0] ? 1 : 0) : v.n[0]], single, false);
    },
    // (A whole number: the counts the lines compare and sum are small, exact in either arithmetic.)
    int: (a: Nd | number): Nd => new Nd([Math.trunc(lift(a).n[0])], single, false),
    floor: each(Math.floor),
    ceil: each(Math.ceil),
    abs: each(Math.abs),
    log2: each(Math.log2),
    exp2: each((x) => 2 ** x),
    min: (a: Nd | number, b: Nd | number): Nd => lift(a).op(b, Math.min),
    max: (a: Nd | number, b: Nd | number): Nd => lift(a).op(b, Math.max),
    pow: (a: Nd | number, b: Nd | number): Nd => lift(a).op(b, Math.pow),
    clamp: (a: Nd | number, lo: number, hi: number): Nd => lift(a).op(lo, Math.max).op(hi, Math.min),
    smoothstep: none('smoothstep'),
    mix: none('mix'),
    select: (c: Nd, a: Nd | number, b: Nd | number): Nd => {
      if (!c.flag || c.n.length !== 1) throw new Error('stand-in: a choice on no flag');
      return c.n[0] ? lift(a) : lift(b);
    },
    ivec2: none('ivec2'),
    If: (c: Nd, body: () => void): void => {
      if (!c.flag || c.n.length !== 1) throw new Error('stand-in: an If on no flag');
      if (c.n[0]) body();
    },
    Loop: (p: { start: Nd; end: Nd; name: string }, body: (a: Record<string, Nd>) => void): void => {
      for (let i = p.start.n[0]; i < p.end.n[0]; i++) {
        try {
          body({ [p.name]: new Nd([i], single, false) });
        } catch (e) {
          if (e === BREAK) return;
          throw e;
        }
      }
    },
    Break: (): never => {
      throw BREAK;
    },
  };
  return MAKERS.map((k) => m[k]);
};
/** A literal of `cloudMarch.ts` (`SHAPE_NODE`, `JUMP_NODE`) as written. */
export function marchLiteralOf(name: string): string {
  const head = `export const ${name}: `;
  const at = MARCH_TEXT.indexOf(head);
  if (at < 0 || MARCH_TEXT.indexOf(head, at + 1) >= 0) throw new Error(`no single ${name}`);
  const open = MARCH_TEXT.indexOf('= {', at) + 2;
  return MARCH_TEXT.slice(open, MARCH_TEXT.indexOf('\n};\n', open) + 2);
}
const OPS_TEXT = `const SHAPE_NODE = ${marchLiteralOf('SHAPE_NODE')};\nreturn ${marchLiteralOf('JUMP_NODE')};`;
/** One arithmetic: float32 (`single`) or doubles; its makers in `MAKERS`' order, and the graph's operations for its rules over them. */
export type Kit = { single: boolean; mk: unknown[]; jn: unknown };
export const KITS: Kit[] = [true, false].map((single) => {
  const mk = makersOf(single);
  return { single, mk, jn: new Function(...MAKERS, OPS_TEXT)(...mk) };
});
/** A node of a kit's arithmetic (a flag where `flag`). */
export const nd = (k: Kit, v: number[], flag = false): Nd => new Nd(v, k.single, flag);

// ------------------------------------------------------------------------------------------------ the walk
/** The loop's lines a step runs, from the step's length to the cut sample's place. */
export const STEP_LINES = graphSlice('const far = cs.greaterThanEqual(steps);', ".toVar('swgCloudTm');");
const NAMES = [...MAKERS, 'JUMP_NODE', 'steadyShareOf', 'farStepOf', 'CLOUD_LAYER_MAX', 'T0', 'T11', 'T14', 'startAt', 'jit', 'iv', 'endT', 'ds', 'steps', 'farN', 'cs', 't', 'rest', 'dsNow', 'bandEnd', 'bandFrom', 'maxT'];
const stepRun = new Function(...NAMES, `${STEP_LINES}\nreturn [tm, cut, over, stepFrom, len, lead];`) as (...a: unknown[]) => Nd[];

/** A ray's numbers as the march takes them: its bands' stretches along it (sorted, apart), its steps and dials, its surface. */
export interface WalkRay {
  /** Each band's stretch along the ray, metres from the lens: [start, end], nearest first, apart. */
  bands: readonly (readonly [number, number])[];
  /** The even steps (the most steps for its slope, `ST`), and the most far steps (`farSteps`, t1.x). */
  steps: number;
  farN: number;
  /** `evenReach` times the scale (t0.y): the in-band metres the even steps spread over at the most. */
  evenReach: number;
  /** The ray's start share (`startAt`), the steady samples' reach (t11.z) and the far fraction (`jit`). */
  startAt: number;
  steady: number;
  jit?: number;
  /** The far steps' dials: `grow` (t0.w), `nearStep`, `farStep` and `stepGrowth` (t14.yzw), each times the scale but the growth. */
  grow?: number;
  nearStep?: number;
  farStep?: number;
  stepGrowth?: number;
  /** The scene's surface along the ray (`maxT`). */
  maxT: number;
}
/** One sample of a walked ray: its place, the metres it stands for, the step's metres past the surface, its step's start, length and
 * lead, and the loop's place and step length after it (`t`, `dsNow`). */
export interface WalkSample {
  tm: number;
  cut: number;
  over: number;
  from: number;
  len: number;
  lead: number;
  t: number;
  dsNow: number;
}
/** The samples the march takes along a ray (the march without the empty-air jump), until its lines end it; what it lets through is
 * the caller's (the loop's stop under `minTransmittance` stands before these lines and changes none of them). */
export function walkRay(k: Kit, r: WalkRay): WalkSample[] {
  const out: WalkSample[] = [];
  // (The ray's entry, its in-band length and its even step, as the graph works them before its loop: in the kit's arithmetic.)
  const iv = r.bands.map(([a, b]) => nd(k, [a, b]));
  const tEnter = nd(k, [1e9]);
  const inBand = nd(k, [0]);
  for (const v of iv) {
    tEnter.assign(tEnter.op(v.x, Math.min));
    inBand.addAssign(v.y.sub(v.x).op(0, Math.max));
  }
  const evenLen = inBand.op(r.evenReach, Math.min);
  const steps = nd(k, [r.steps]);
  const ds = evenLen.div(Math.max(r.steps, 1));
  const maxT = nd(k, [r.maxT]);
  if (!(tEnter.n[0] < maxT.n[0] && evenLen.n[0] > 0)) return out;
  const endT = maxT.op(iv.reduce((a, v) => Math.max(a, v.n[1]), 0), Math.min);
  const t = tEnter.toVar();
  const rest = nd(k, [0]);
  const dsNow = ds.toVar();
  const bandEnd = nd(k, [-1]);
  for (const v of iv) if (tEnter.n[0] >= v.n[0] && tEnter.n[0] < v.n[1]) bandEnd.assign(nd(k, [v.n[1]]));
  const bandFrom = tEnter.toVar();
  const T0 = nd(k, [0, r.evenReach, 1, r.grow ?? 0.016]);
  const T11 = nd(k, [1, 0, r.steady, 0]);
  const T14 = nd(k, [60, r.nearStep ?? 30, r.farStep ?? 900, r.stepGrowth ?? 0.1]);
  const farN = nd(k, [r.farN]);
  const jit = nd(k, [r.jit ?? 0.5]);
  const startAt = nd(k, [r.startAt]);
  for (let c = 0; c < r.steps + r.farN; c++) {
    let s: Nd[];
    try {
      s = stepRun(...k.mk, k.jn, steadyShareOf, farStepOf, CLOUD_LAYER_MAX, T0, T11, T14, startAt, jit, iv, endT, ds, steps, farN, nd(k, [c]), t, rest, dsNow, bandEnd, bandFrom, maxT);
    } catch (e) {
      if (e === BREAK) return out;
      throw e;
    }
    out.push({ tm: s[0].n[0], cut: s[1].n[0], over: s[2].n[0], from: s[3].n[0], len: s[4].n[0], lead: s[5].n[0], t: t.n[0], dsNow: dsNow.n[0] });
  }
  return out;
}
