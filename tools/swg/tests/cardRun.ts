// A compute whose threads work a group at a time, run in node from its module's own text: the whole file but its imports, over a stand-in of the
// shading language's values that works each line as it is met. The threads of a group share a table and wait for one another once: each is run as
// far as the wait, filling the table, and then all of them again from the start with the table as it stands, which writes nothing in it a second
// time. For the thin rays' fan and the long ones' (`thinRays.test.ts`, `longRays.test.ts`). Not a test itself.
//
// A number is rounded to the card's 32 bits after every sum. A whole number and a fraction put together throw, where the card's own language would
// quietly cut the fraction off.
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Kind = 'f' | 'i' | 'u' | 'b';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

const FIT: Record<Kind, (x: number) => number> = { f: Math.fround, i: (x) => Math.trunc(x) | 0, u: (x) => Math.trunc(x) >>> 0, b: (x) => (x ? 1 : 0) };
const PARTS: Record<string, number> = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };

/** A value of the card's: one number or a few, of one kind. */
export class N {
  n: number[];
  kind: Kind;
  constructor(n: number[], kind: Kind = 'f') {
    this.n = n.map(FIT[kind]);
    this.kind = kind;
  }
  /** This and `o` put together part by part, one number with each of several. */
  with(o: N | number, f: (a: number, b: number) => number, kind: Kind = this.kind): N {
    const b = typeof o === 'number' ? [o] : o.n;
    if (typeof o === 'number' ? this.kind !== 'f' && !Number.isInteger(o) : o.kind !== this.kind) throw new Error(`cardRun: ${this.kind} with ${typeof o === 'number' ? o : o.kind}`);
    const a = this.n;
    if (a.length !== 1 && b.length !== 1 && a.length !== b.length) throw new Error(`cardRun: ${a.length} numbers with ${b.length}`);
    return new N(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => f(a[a.length === 1 ? 0 : i], b[b.length === 1 ? 0 : i])), kind);
  }
  each(f: (a: number) => number): N {
    return new N(this.n.map(f), this.kind);
  }
  mul(o: N | number): N {
    return this.with(o, (a, b) => a * b);
  }
  add(o: N | number): N {
    return this.with(o, (a, b) => a + b);
  }
  sub(o: N | number): N {
    return this.with(o, (a, b) => a - b);
  }
  div(o: N | number): N {
    return this.with(o, (a, b) => a / b);
  }
  mod(o: N | number): N {
    return this.with(o, (a, b) => a - b * Math.floor(a / b));
  }
  pow(o: N | number): N {
    return this.with(o, Math.pow);
  }
  negate(): N {
    return this.each((a) => -a);
  }
  sign(): N {
    return this.each(Math.sign);
  }
  log(): N {
    return this.each(Math.log);
  }
  dot(o: N): N {
    return new N([this.n.reduce((s, a, i) => s + a * o.n[i], 0)]);
  }
  greaterThan(o: N | number): N {
    return this.with(o, (a, b) => (a > b ? 1 : 0), 'b');
  }
  greaterThanEqual(o: N | number): N {
    return this.with(o, (a, b) => (a >= b ? 1 : 0), 'b');
  }
  lessThan(o: N | number): N {
    return this.with(o, (a, b) => (a < b ? 1 : 0), 'b');
  }
  lessThanEqual(o: N | number): N {
    return this.with(o, (a, b) => (a <= b ? 1 : 0), 'b');
  }
  equal(o: N | number): N {
    return this.with(o, (a, b) => (a === b ? 1 : 0), 'b');
  }
  and(o: N): N {
    return this.with(o, (a, b) => (a && b ? 1 : 0));
  }
  or(o: N): N {
    return this.with(o, (a, b) => (a || b ? 1 : 0));
  }
  not(): N {
    return this.each((a) => (a ? 0 : 1));
  }
  /** How far a shift goes is told in whole numbers of either kind. */
  shiftLeft(o: N | number): N {
    return this.each((a) => a << (typeof o === 'number' ? o : o.n[0]));
  }
  shiftRight(o: N | number): N {
    const by = typeof o === 'number' ? o : o.n[0];
    return this.each((a) => (this.kind === 'u' ? a >>> by : a >> by));
  }
  bitAnd(o: N | number): N {
    return this.with(o, (a, b) => a & b);
  }
  bitOr(o: N | number): N {
    return this.with(o, (a, b) => a | b);
  }
  toVar(): N {
    return new N(this.n, this.kind);
  }
  assign(o: N | number): void {
    const n = typeof o === 'number' ? [o] : o.n;
    if (typeof o !== 'number' && o.kind !== this.kind) throw new Error(`cardRun: ${o.kind} kept as ${this.kind}`);
    this.n = (n.length === 1 ? this.n.map(() => n[0]) : n).map(FIT[this.kind]);
  }
  addAssign(o: N | number): void {
    this.assign(this.add(o));
  }
  mulAssign(o: N | number): void {
    this.assign(this.mul(o));
  }
}
const SOME = ['x', 'y', 'z', 'w', 'r', 'g', 'b', 'a', 'xy', 'xz', 'zw', 'xyz', 'rgb'];
for (const s of SOME)
  Object.defineProperty(N.prototype, s, {
    get(this: N) {
      return new N([...s].map((c) => {
        const v = this.n[PARTS[c]];
        if (v === undefined) throw new Error(`cardRun: .${s} of ${this.n.length}`);
        return v;
      }), this.kind);
    },
  });

/** A matrix of the card's. */
export class M4 {
  readonly e: ArrayLike<number>;
  constructor(m: THREE.Matrix4) {
    this.e = m.elements;
  }
  mul(v: N): N {
    const e = this.e;
    return new N([0, 1, 2, 3].map((r) => e[r] * v.n[0] + e[4 + r] * v.n[1] + e[8 + r] * v.n[2] + e[12 + r] * v.n[3]));
  }
}

const lift = (v: N | number): N => (typeof v === 'number' ? new N([v]) : v);
const each = (f: (x: number) => number) => (v: N | number): N => lift(v).each(f);
const two = (f: (a: number, b: number) => number) => (a: N | number, ...more: (N | number)[]): N => more.reduce<N>((s, b) => s.with(b, f), typeof a === 'number' && typeof more[0] !== 'number' ? new N([a], (more[0] as N).kind) : lift(a));
const sized = (size: number, kind: Kind) => (...q: (N | number)[]): N => {
  const n = q.flatMap((v) => lift(v).n);
  if (n.length !== 1 && n.length !== size) throw new Error(`cardRun: ${size} numbers made of ${n.length}`);
  return new N(n.length === 1 ? new Array<number>(size).fill(n[0]) : n, kind);
};
/** Thrown by a thread at the wait, and out of a loop. */
const WAIT = Symbol('wait');
const OUT = Symbol('out');

/** What a compute reads and writes outside itself, by the pictures it names. */
export interface CardHands {
  /** A picture that is filtered read at `at` (0 to 1 each way), `page` of it where it has pages. */
  read?(picture: Any, at: number[], page: number): number[];
  store?(picture: Any, at: number[], v: number[]): void;
  /** One texel of a picture: a flat one's by its column and row, one with depth by its three places. */
  load?(picture: Any, at: number[]): number[];
  /** How many texels a flat picture has each way. */
  size?(picture: Any): number;
}

export interface CardModule {
  /** What the module hands out, run over the stand-in. */
  readonly out: Record<string, Any>;
  /** One group of a compute's threads. */
  group(compute: Any, id: number): void;
  /** One thread of a compute whose threads wait for nobody. */
  thread(compute: Any, id: number): void;
}

/** The module at `path` under `src/`, run from its text. `hands` for its pictures, `instead` for names it imports that the test stands in for. */
export async function cardModule(path: string, hands: CardHands, instead: Record<string, Any> = {}, edit: (text: string) => string = (t) => t): Promise<CardModule> {
  const file = resolve(ROOT, 'src', path);
  const me = { x: 0 };
  const group = { x: 0 };
  const alone = { x: 0 };
  let waited = false;
  let table = new Uint32Array(0);
  const whole = (o: Any) => {
    const from: number = o.start === undefined ? 0 : lift(o.start).n[0];
    const end = lift(o.end).n[0];
    const cond: string = o.condition ?? '<';
    const holds = (i: number): boolean => (cond === '<' ? i < end : cond === '<=' ? i <= end : cond === '>=' ? i >= end : i > end);
    const by: number = o.update === '--' ? -1 : typeof o.update === 'number' ? o.update : 1;
    return { from, holds, by };
  };
  const filtered = (picture: Any, at: N, page = 0): Any => ({ depth: (k: N) => filtered(picture, at, k.n[0]), level: () => new N(hands.read!(picture, at.n, page)) });
  const write = (picture: Any, at: N, v: N, page = 0): Any => ({ depth: (k: N) => write(picture, at, v, k.n[0]), toWriteOnly() {}, toStack: () => hands.store?.(picture, at.n.length === 2 ? [...at.n, page] : at.n, v.n) });
  const TSL: Record<string, Any> = {
    Fn: (f: (...a: Any[]) => Any) => (...a: Any[]) => ({ compute: (count: number, size: number[]) => ({ count, size, run: () => f(a) }) }),
    If: (c: N, f: () => void) => {
      if (c.kind !== 'b') throw new Error('cardRun: no yes or no');
      if (c.n[0]) f();
      return { Else: (g: () => void) => void (c.n[0] || g()) };
    },
    Loop: (o: Any, f: (i: Any) => void) => {
      const { from, holds, by } = whole(o);
      for (let i = from; holds(i); i += by) {
        try {
          f({ [o.name ?? 'i']: new N([i], 'i') });
        } catch (e) {
          if (e === OUT) return;
          throw e;
        }
      }
    },
    Break: () => {
      throw OUT;
    },
    abs: each(Math.abs), asin: each(Math.asin), ceil: each(Math.ceil), cos: each(Math.cos), exp: each(Math.exp), floor: each(Math.floor), fract: each((x) => x - Math.floor(x)), log: each(Math.log), sin: each(Math.sin), sqrt: each(Math.sqrt),
    // (To the even one from half way, as the card has it.)
    round: each((x) => (Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : Math.round(x))),
    atan: (y: N, x?: N) => (x === undefined ? lift(y).each(Math.atan) : lift(y).with(x, Math.atan2)),
    max: two(Math.max), min: two(Math.min),
    clamp: (v: N, lo: N | number, hi: N | number) => two(Math.min)(two(Math.max)(v, lo), hi),
    dot: (a: N, b: N) => a.dot(b), length: (a: N) => new N([Math.hypot(...a.n)]),
    mix: (a: N | number, b: N | number, f: N | number) => lift(a).mul(lift(1).sub(f)).add(lift(b).mul(f)),
    smoothstep: (lo: N | number, hi: N | number, v: N) => lift(v).sub(lo).div(lift(hi).sub(lo)).each((x) => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); }),
    select: (c: N, a: N | number, b: N | number) => {
      if (c.kind !== 'b') throw new Error('cardRun: no yes or no');
      return lift(c.n[0] ? a : b).toVar();
    },
    float: (v: N | number) => new N(lift(v).n.slice(0, 1)), int: (v: N | number) => new N(lift(v).n.slice(0, 1), 'i'), uint: (v: N | number) => new N(lift(v).n.slice(0, 1), 'u'),
    vec2: sized(2, 'f'), vec3: sized(3, 'f'), vec4: sized(4, 'f'), ivec2: sized(2, 'i'), ivec3: sized(3, 'i'),
    floatBitsToUint: (v: N) => new N([new Uint32Array(new Float32Array([v.n[0]]).buffer)[0]], 'u'),
    renderGroup: 0,
    uniform: (v: Any) => ({ setGroup: () => (v.isMatrix4 ? new M4(v) : new Live(v)) }),
    texture: filtered, texture3D: filtered, storageTexture: write, storageTexture3D: write,
    normalize: (a: N) => a.div(Math.hypot(...a.n)),
    texture3DLoad: (picture: Any, at: N) => new N(hands.load!(picture, at.n)),
    // (By the picture its node holds now, for one may be handed another after the program is written.)
    textureLoad: (picture: Any) => {
      const node = { value: picture, get size() { return hands.size!(node.value); }, load: (at: N) => new N(hands.load!(node.value, at.n)) };
      return node;
    },
    instanceIndex: new Live({ toArray: () => [alone.x] }, 'u'),
    textureSize: (m: Any) => new N([m.size, m.size], 'u'),
    workgroupArray: (_: string, size: number) => {
      table = new Uint32Array(size);
      return {
        element: (at: N) => {
          const i = at.n[0];
          if (i < 0 || i >= size) throw new Error(`cardRun: place ${i} of a table of ${size}`);
          const v = new N([table[i]], 'u');
          // The second time round the table stands as it was filled.
          v.assign = (o) => void (waited || (table[i] = lift(o).n[0]));
          return v;
        },
      };
    },
    workgroupBarrier: () => {
      if (!waited) throw WAIT;
    },
    get localId() { return { get x() { return new N([me.x], 'u'); } }; },
    get workgroupId() { return { get x() { return new N([group.x], 'u'); } }; },
  };
  const env: Record<string, Any> = {};
  const text = edit(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
  for (const m of text.matchAll(/^import (type )?(?:\* as (\w+)|\{([^}]*)\}) from '([^']+)';$/gm)) {
    if (m[1]) continue;
    const from = m[4] === 'three/tsl' ? TSL : m[4].startsWith('.') ? await import(pathToFileURL(resolve(dirname(file), m[4])).href) : await import(m[4]);
    if (m[2]) env[m[2]] = from;
    else
      for (const part of m[3].split(',').map((s) => s.trim()).filter((s) => s && !s.startsWith('type '))) {
        const [name, as = name] = part.split(' as ');
        env[as] = instead[name] ?? from[name];
      }
  }
  Object.assign(env, instead);
  const js = stripTypeScriptTypes(text.replace(/^import [^;]*;$/gm, '')).replace(/^export /gm, '');
  const names = [...text.matchAll(/^export (?:class|function|const) (\w+)/gm)].map((m) => m[1]);
  const out = new Function(...Object.keys(env), `"use strict";\n${js}\nreturn { ${names.join(', ')} };`)(...Object.values(env)) as Record<string, Any>;
  return {
    out,
    thread(compute, id) {
      // (One may be asked for while another runs, by what that one reads.)
      const was = alone.x;
      alone.x = id;
      compute.run();
      alone.x = was;
    },
    group(compute, id) {
      group.x = id;
      table.fill(0);
      waited = false;
      for (me.x = 0; me.x < compute.size[0]; me.x++) {
        try {
          compute.run();
          throw new Error('cardRun: a thread that never waits');
        } catch (e) {
          if (e !== WAIT) throw e;
        }
      }
      waited = true;
      for (me.x = 0; me.x < compute.size[0]; me.x++) compute.run();
    },
  };
}

/** A uniform's numbers, read where they stand each time they are asked for, and some of them likewise. */
class Live extends N {
  constructor(v: Any, kind: Kind = 'f') {
    super([0], kind);
    Object.defineProperty(this, 'n', { get: () => (v.toArray() as number[]).map(FIT[kind]), set() {} });
    for (const s of SOME) Object.defineProperty(this, s, { get: () => new Live({ toArray: () => [...s].map((c) => (v.toArray() as number[])[PARTS[c]]) }, kind) });
  }
}
