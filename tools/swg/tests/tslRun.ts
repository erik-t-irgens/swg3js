// A graph maker's own TSL lines, run as script (row 16e's fixes, 5 December), as `glslRun.ts` runs a GLSL function's body:
// node builds no graph to run, so the few lines a test holds the card's arithmetic to are taken out of the game's source word
// for word and run over a stand-in of TSL's vectors, in doubles or with every operation rounded to a single float as the card
// rounds it (`Math.fround`). A hand-written copy of a sum beside a text pin of it can drift from the line it stands for with
// every suite green (row 16e's check found the composite's float checks so); the line itself, run, cannot.
//
// What runs: `.mul`, `.add`, `.sub`, `.div`, `.max`, `.min` (a scalar broadcast over a vector), `.greaterThan` (one or nought, a
// component each, for `select`), `.lessThan` the other way, `.and`, `.negate`, `.dot`, the swizzles `.x` `.y` `.z` `.w` `.r` `.g` `.b` `.rgb` `.xy` `.a`, `.toVar()` (itself), `.assign` (in place), and the makers
// `float`, `vec2`, `vec3`, `vec4`, `max`, `min`, `abs` and `select` (the see-through wave's lines); every other name the lines use is the
// test's to hand in (an unknown one throws when it runs). The card may fuse a multiply and an add, which rounds once where this
// rounds twice, so a claim to the bit holds on the card only where it holds either way (a term that is exactly nought).
//
// Plain type stripping.

/** A vector (or a scalar, one component) of the stand-in, its numbers in `n`. */
export class TslV {
  readonly n: number[];
  readonly single: boolean;
  constructor(n: number[], single: boolean) {
    this.n = single ? n.map(Math.fround) : n;
    this.single = single;
  }
  op(o: TslV | number, f: (a: number, b: number) => number): TslV {
    const b = typeof o === 'number' ? [o] : o.n;
    const a = this.n;
    const size = a.length === 1 ? b.length : a.length;
    if (a.length !== 1 && b.length !== 1 && a.length !== b.length) throw new Error(`tslRun: a ${a.length}-vector with a ${b.length}-vector`);
    const out: number[] = [];
    for (let i = 0; i < size; i++) {
      const r = f(a[a.length === 1 ? 0 : i], b[b.length === 1 ? 0 : i]);
      out.push(this.single ? Math.fround(r) : r);
    }
    return new TslV(out, this.single);
  }
  mul(o: TslV | number): TslV {
    return this.op(o, (a, b) => a * b);
  }
  add(o: TslV | number): TslV {
    return this.op(o, (a, b) => a + b);
  }
  sub(o: TslV | number): TslV {
    return this.op(o, (a, b) => a - b);
  }
  div(o: TslV | number): TslV {
    return this.op(o, (a, b) => a / b);
  }
  max(o: TslV | number): TslV {
    return this.op(o, Math.max);
  }
  min(o: TslV | number): TslV {
    return this.op(o, Math.min);
  }
  /** One where this is more than `o`, else nought, a component each (what `select` takes). */
  greaterThan(o: TslV | number): TslV {
    return this.op(o, (a, b) => (a > b ? 1 : 0));
  }
  negate(): TslV {
    return this.mul(-1);
  }
  /** One where this is less than `o`, else nought. */
  lessThan(o: TslV | number): TslV {
    return this.op(o, (a, b) => (a < b ? 1 : 0));
  }
  /** The two with the equal in them. */
  greaterThanEqual(o: TslV | number): TslV {
    return this.op(o, (a, b) => (a >= b ? 1 : 0));
  }
  lessThanEqual(o: TslV | number): TslV {
    return this.op(o, (a, b) => (a <= b ? 1 : 0));
  }
  /** One where both this and `o` hold, else nought. */
  and(o: TslV): TslV {
    return this.op(o, (a, b) => (a !== 0 && b !== 0 ? 1 : 0));
  }
  /** The two laid along one another: one number, as `dot` gives. */
  dot(o: TslV): TslV {
    return new TslV([this.op(o, (a, b) => a * b).n.reduce((s, v) => s + v, 0)], this.single);
  }
  pick(at: number[]): TslV {
    for (const i of at) if (i >= this.n.length) throw new Error(`tslRun: component ${i} of a ${this.n.length}-vector`);
    return new TslV(at.map((i) => this.n[i]), this.single);
  }
  get x(): TslV {
    return this.pick([0]);
  }
  get y(): TslV {
    return this.pick([1]);
  }
  get z(): TslV {
    return this.pick([2]);
  }
  get w(): TslV {
    return this.pick([3]);
  }
  get a(): TslV {
    return this.pick([3]);
  }
  get r(): TslV {
    return this.pick([0]);
  }
  get g(): TslV {
    return this.pick([1]);
  }
  get b(): TslV {
    return this.pick([2]);
  }
  get rgb(): TslV {
    return this.pick([0, 1, 2]);
  }
  get xyz(): TslV {
    return this.pick([0, 1, 2]);
  }
  get xy(): TslV {
    return this.pick([0, 1]);
  }
  get zw(): TslV {
    return this.pick([2, 3]);
  }
  toVar(): TslV {
    return this;
  }
  /** A var multiplied in place. */
  mulAssign(o: TslV | number): TslV {
    return this.assign(this.mul(o));
  }
  /** A var given a new value of its own size, in place (TSL's `.assign` on a `toVar`: small fixes 2's under-water lines). */
  assign(o: TslV | number): TslV {
    const b = typeof o === 'number' ? [o] : o.n;
    if (b.length !== this.n.length) throw new Error(`tslRun: a ${this.n.length}-vector assigned a ${b.length}-vector`);
    for (let i = 0; i < b.length; i++) this.n[i] = this.single ? Math.fround(b[i]) : b[i];
    return this;
  }
}

/**
 * A picture of four numbers a point with its smaller sizes beside it (`mipmaps`), laid again and again past its edges, read as the card reads
 * it: between the four points of a size and between two sizes. `from` reads a stored number (three's `fromHalfFloat`).
 */
export function readSized(sizes: ArrayLike<{ data: ArrayLike<number>; width: number; height: number }>, u: number, v: number, size: number, from: (bits: number) => number): number[] {
  const out = [0, 0, 0, 0];
  const held = Math.min(sizes.length - 1, Math.max(0, size));
  const low = Math.floor(held);
  for (const [at, share] of [[low, low + 1 - held], [Math.min(low + 1, sizes.length - 1), held - low]] as const) {
    if (share === 0) continue;
    const { data, width: w, height: h } = sizes[at];
    const x = u * w - 0.5;
    const y = v * h - 0.5;
    const i = Math.floor(x);
    const j = Math.floor(y);
    for (const p of [0, 1])
      for (const q of [0, 1]) {
        const k = ((((j + q) % h) + h) % h) * w + ((((i + p) % w) + w) % w);
        for (let c = 0; c < 4; c++) out[c] += share * (p ? x - i : i + 1 - x) * (q ? y - j : j + 1 - y) * from(data[k * 4 + c]);
      }
  }
  return out;
}

/** The makers the lines call, in doubles or single floats: a maker of one number broadcasts it, else its parts are its size. */
export function tslMakers(single: boolean): {
  float: (...a: (TslV | number)[]) => TslV;
  vec2: (...a: (TslV | number)[]) => TslV;
  vec3: (...a: (TslV | number)[]) => TslV;
  vec4: (...a: (TslV | number)[]) => TslV;
  max: (a: TslV | number, b: TslV | number) => TslV;
  min: (a: TslV | number, b: TslV | number) => TslV;
  abs: (a: TslV | number) => TslV;
  select: (c: TslV | number, a: TslV | number, b: TslV | number) => TslV;
} {
  const lift = (a: TslV | number): TslV => (typeof a === 'number' ? new TslV([a], single) : a);
  const sized =
    (size: number) =>
    (...args: (TslV | number)[]): TslV => {
      const n: number[] = [];
      for (const a of args) n.push(...lift(a).n);
      if (n.length === 1) return new TslV(new Array<number>(size).fill(n[0]), single);
      if (n.length !== size) throw new Error(`tslRun: a ${size}-vector made of ${n.length} numbers`);
      return new TslV(n, single);
    };
  // `select(c, a, b)`: `a` where `c` is not nought, else `b`, a component each (a scalar condition broadcast), as WGSL's select.
  const select = (c: TslV | number, a: TslV | number, b: TslV | number): TslV => {
    const C = lift(c).n;
    const A = lift(a).n;
    const B = lift(b).n;
    const size = Math.max(C.length, A.length, B.length);
    const out: number[] = [];
    for (let i = 0; i < size; i++) out.push(C[C.length === 1 ? 0 : i] !== 0 ? A[A.length === 1 ? 0 : i] : B[B.length === 1 ? 0 : i]);
    return new TslV(out, single);
  };
  return { float: sized(1), vec2: sized(2), vec3: sized(3), vec4: sized(4), max: (a, b) => lift(a).max(b), min: (a, b) => lift(a).min(b), abs: (a) => new TslV(lift(a).n.map(Math.abs), single), select };
}

/** The whole lines of `src` holding each of `starts` (each found exactly once, or it throws), in order. */
export function tslLines(src: string, starts: string[]): string {
  const out: string[] = [];
  for (const s of starts) {
    const at = src.indexOf(s);
    if (at < 0 || src.indexOf(s, at + 1) >= 0) throw new Error(`tslRun: ${at < 0 ? 'no' : 'more than one'} line holding ${JSON.stringify(s)}`);
    const from = src.lastIndexOf('\n', at) + 1;
    const to = src.indexOf('\n', at);
    out.push(src.slice(from, to < 0 ? src.length : to).trim());
  }
  return out.join('\n');
}

/** The body of a class's method out of `src`, between its own braces (the class found by `class <name>`, the method after it). */
export function tslMethodBody(src: string, className: string, method: string): string {
  const cls = src.indexOf(`class ${className} `);
  if (cls < 0) throw new Error(`tslRun: no class ${className}`);
  const head = src.indexOf(`${method}(`, cls);
  if (head < 0) throw new Error(`tslRun: no ${method} in ${className}`);
  const open = src.indexOf('{', head);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open + 1, i);
  }
  throw new Error(`tslRun: ${className}.${method} has no closing brace`);
}

/** Script text run with `env`'s names bound (a body that returns answers what it returns; lines end with `return <name>;`). Built once for the same lines and names, since a test runs them a few hundred thousand times. */
const built = new Map<string, (...a: unknown[]) => unknown>();
export function tslRun(body: string, env: Record<string, unknown>): unknown {
  const names = Object.keys(env);
  const key = `${names.join()}|${body}`;
  let run = built.get(key);
  if (!run) built.set(key, (run = new Function(...names, body) as (...a: unknown[]) => unknown));
  return run(...names.map((k) => env[k]));
}
