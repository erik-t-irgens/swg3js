// A fragment program's own text run in node, a pixel at a time: the WGSL three writes for one of the game's graphs (`wgslBuild.ts`),
// read by its own grammar and worked out over plain numbers, vectors and matrices, as `wgslRun.ts` does for the land shadow's few
// lines. For a program of arithmetic alone: a picture is what the test answers for it. The functions a program carries beside its
// entry are run too, called by it or by the test (`functionOf`), their loops with them. Not a test itself.
//
// Numbers are doubles, so the last bits differ from the card's. What is no number here is none there: a card may write anything
// for it (three's own `max(colour, 0)` made it black, which is how one belt's band came to be drawn as nothing).

export type Value = number | boolean | number[];
type Scope = Map<string, Value>;

const VEC: Record<string, number> = { vec2: 2, vec3: 3, vec4: 4 };
const PART: Record<string, number> = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };

const each = (f: (...a: number[]) => number) => (...v: Value[]): Value => {
  const long = v.find((x) => Array.isArray(x)) as number[] | undefined;
  if (!long) return f(...(v as number[]));
  return long.map((_, i) => f(...v.map((x) => (Array.isArray(x) ? x[i] : (x as number)))));
};
const dot = (a: Value, b: Value): number => (a as number[]).reduce((s, x, i) => s + x * (b as number[])[i], 0);

const CALLS: Record<string, (...a: Value[]) => Value> = {
  abs: each(Math.abs),
  acos: each(Math.acos),
  asin: each(Math.asin),
  atan2: each(Math.atan2),
  cos: each(Math.cos),
  exp: each(Math.exp),
  floor: each(Math.floor),
  fract: each((x) => x - Math.floor(x)),
  log: each(Math.log),
  log2: each(Math.log2),
  max: each(Math.max),
  min: each(Math.min),
  mix: each((a, b, t) => a * (1 - t) + b * t),
  pow: each(Math.pow),
  sign: each(Math.sign),
  sin: each(Math.sin),
  sqrt: each(Math.sqrt),
  step: each((edge, x) => (x >= edge ? 1 : 0)),
  clamp: each((x, a, b) => Math.min(Math.max(x, a), b)),
  dot,
  i32: each(Math.trunc),
  u32: each(Math.trunc),
  cross: (a, b) => {
    const [p, q] = [a as number[], b as number[]];
    return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  },
  length: (a) => Math.sqrt(dot(a, a)),
  normalize: (a) => {
    const l = Math.sqrt(dot(a, a));
    return (a as number[]).map((x) => x / l);
  },
};

const BINARY: Record<string, (a: number, b: number) => number | boolean> = {
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '<': (a, b) => a < b,
  '>': (a, b) => a > b,
  '<=': (a, b) => a <= b,
  '>=': (a, b) => a >= b,
  '==': (a, b) => a === b,
  '!=': (a, b) => a !== b,
};
const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/']];

const TOKENS = /\d+\.?\d*(?:[eE][-+]?\d+)?[fu]?|[A-Za-z_]\w*(?:<[^<>;(){}]*>)?|<=|>=|==|!=|&&|\|\||\+\+|[-+*/<>=!(){},;.:[\]]/g;
const tokensOf = (text: string): string[] => text.replace(/\/\/[^\n]*/g, '').match(TOKENS) ?? [];

/** A function a program carries: what it is handed, by name, and its body. */
interface Carried {
  names: string[];
  body: string[];
}

/** Every function of `wgsl` with a name of its own, the entry aside. */
function carriedBy(wgsl: string): Map<string, Carried> {
  const out = new Map<string, Carried>();
  for (const m of wgsl.matchAll(/^fn (\w+) ?\(([^)]*)\)[^{]*\{/gm)) {
    let deep = 1;
    let end = m.index + m[0].length;
    for (; deep > 0 && end < wgsl.length; end++) deep += wgsl[end] === '{' ? 1 : wgsl[end] === '}' ? -1 : 0;
    out.set(m[1], { names: [...m[2].matchAll(/(\w+) ?:/g)].map((n) => n[1]), body: tokensOf(wgsl.slice(m.index + m[0].length - 1, end)) });
  }
  return out;
}

/** What a run answered: the pixel's colour, how many calls of each name were worked out, every number that was none, by the name it was kept under, and whatever else the text kept, by its name. */
export interface Ran {
  colour: number[];
  /** Whether the pixel was let go, and its colour is written nowhere. */
  gone: boolean;
  calls: Record<string, number>;
  none: string[];
  kept(name: string): Value;
}

/**
 * The fragment stage `wgsl` as a function of the pixel: `given` names what it is handed (its varyings, and each uniform by its own
 * name in its struct). `more` answers the calls this knows nothing of, a picture's reads above all: each is handed what the text
 * hands it, a picture by what `given` says for its name.
 */
export function pixelOf(wgsl: string, more: Readonly<Record<string, (...a: Value[]) => Value>> = {}): (given: Readonly<Record<string, Value>>) => Ran {
  const at = wgsl.search(/@fragment\b/);
  const tokens = tokensOf(wgsl.slice(wgsl.indexOf('{', at)));
  const carried = carriedBy(wgsl);
  return (given) => {
    const calls: Record<string, number> = {};
    const none: string[] = [];
    const r = run(tokens, given, null, carried, more, calls, none);
    return { colour: r.scope.get('output.color') as number[], gone: r.gone, calls, none, kept: r.kept };
  };
}

/**
 * The function `name` that the program `wgsl` carries, run by itself: handed its own arguments in their order, and `given` for
 * whatever else its text reads (its uniforms, by their own names).
 */
export function functionOf(wgsl: string, name: string, more: Readonly<Record<string, (...a: Value[]) => Value>> = {}): (given: Readonly<Record<string, Value>>, ...a: Value[]) => Value {
  const carried = carriedBy(wgsl);
  const f = carried.get(name);
  if (!f) throw new Error(`wgslEval: the program carries no ${name}`);
  return (given, ...a) => run(f.body, given, Object.fromEntries(f.names.map((n, k) => [n, a[k]])), carried, more, {}, []).answer!;
}

/** One body run, the entry's (`own` null) or that of a function the program carries, with its own arguments in `own`. */
function run(tokens: string[], given: Readonly<Record<string, Value>>, own: Readonly<Record<string, Value>> | null, carried: Map<string, Carried>, more: Readonly<Record<string, (...a: Value[]) => Value>>, calls: Record<string, number>, none: string[]): { scope: Scope; gone: boolean; answer: Value | null; kept(name: string): Value } {
  {
    const scope: Scope = new Map(Object.entries({ ...given, ...own }));
    let answer: Value | null = null;
    let gone = false;
    let i = 0;
    const next = (): string => tokens[i++];
    const need = (t: string): void => {
      const got = next();
      if (got !== t) throw new Error(`wgslEval: "${t}" wanted, "${got}" found before "${tokens.slice(i, i + 8).join(' ')}"`);
    };
    const parts = (v: Value, name: string): Value => {
      if (!Array.isArray(v)) throw new Error(`wgslEval: .${name} of no vector`);
      const n = [...name].map((c) => v[PART[c]]);
      return n.length === 1 ? n[0] : n;
    };
    const atom = (): Value => {
      const t = next();
      if (t === '(') {
        const v = tree(0);
        need(')');
        return v;
      }
      if (t === '-') {
        const v = after();
        return Array.isArray(v) ? v.map((x) => -x) : -(v as number);
      }
      if (t === '!') return !after();
      if (/^\d/.test(t)) return parseFloat(t);
      if (tokens[i] === '(') {
        next();
        const a: Value[] = [];
        while (tokens[i] !== ')') {
          a.push(tree(0));
          if (tokens[i] === ',') next();
        }
        next();
        const name = t.replace(/<.*/, '');
        calls[name] = (calls[name] ?? 0) + 1;
        if (VEC[name]) {
          const all = a.flat() as number[];
          return all.length === 1 ? new Array(VEC[name]).fill(all[0]) : all;
        }
        if (name === 'f32') return a[0];
        // (A matrix is its columns.)
        if (name === 'mat4x4') return a as unknown as Value;
        const f = more[name] ? undefined : carried.get(name);
        if (f) return run(f.body, given, Object.fromEntries(f.names.map((n, k) => [n, a[k]])), carried, more, calls, none).answer!;
        const call = more[name] ?? CALLS[name];
        if (!call) throw new Error(`wgslEval: no ${name} here`);
        return call(...a);
      }
      // a uniform is `struct.name`, and goes by its own name
      if ((t === 'render' || t === 'object') && tokens[i] === '.') {
        next();
        return kept(next());
      }
      return kept(t);
    };
    const kept = (name: string): Value => {
      const v = scope.get(name);
      if (v === undefined) throw new Error(`wgslEval: ${name} was never handed over`);
      return v;
    };
    const after = (): Value => {
      let v = atom();
      while (tokens[i] === '.' || tokens[i] === '[') {
        if (next() === '[') {
          v = (v as unknown as Value[])[tree(0) as number];
          if (v === undefined) throw new Error('wgslEval: read past the end of an array');
          need(']');
          continue;
        }
        const name = next();
        // (An array of numbers goes by its uniform's name.)
        if (name !== 'value') v = parts(v, name);
      }
      return v;
    };
    const tree = (level: number): Value => {
      if (level === LEVELS.length) return after();
      let a = tree(level + 1);
      while (LEVELS[level].includes(tokens[i])) {
        const op = next();
        const b = tree(level + 1);
        a = op === '&&' ? (a as boolean) && (b as boolean) : op === '||' ? (a as boolean) || (b as boolean) : (each(BINARY[op] as never)(a, b) as Value);
      }
      return a;
    };
    const skip = (): void => {
      need('{');
      for (let deep = 1; deep > 0; ) {
        const t = next();
        if (t === '{') deep++;
        else if (t === '}') deep--;
      }
    };
    const keep = (name: string, v: Value): void => {
      if ((Array.isArray(v) ? v : [v]).some((x) => typeof x === 'number' && !Number.isFinite(x))) none.push(name);
      scope.set(name, v);
    };
    const block = (): void => {
      need('{');
      while (tokens[i] !== '}') {
        line();
        if (answer !== null) return;
      }
      next();
    };
    const line = (): void => {
      const t = next();
      if (t === ';') return;
      if (t === 'return') {
        // (The entry's own answer is its colour, which is read by its name.)
        if (own === null) while (next() !== ';');
        else answer = tree(0);
        return;
      }
      if (t === 'var') {
        const name = next();
        need(':');
        while (tokens[i] !== '=' && tokens[i] !== ';') next();
        if (next() === '=') {
          keep(name, tree(0));
          need(';');
        }
        return;
      }
      if (t === 'for') {
        need('(');
        line();
        const asks = i;
        while (next() !== ';');
        const steps = i;
        while (tokens[i] !== '{') next();
        const body = i;
        for (;;) {
          i = asks;
          if (!tree(0)) break;
          i = body;
          block();
          if (answer !== null) return;
          i = steps;
          const name = next();
          need('++');
          scope.set(name, (kept(name) as number) + 1);
        }
        i = body;
        skip();
        return;
      }
      // A pixel let go: the text runs on, and what it comes to is written nowhere.
      if (t === 'discard') {
        need(';');
        gone = true;
        return;
      }
      if (t === 'if') {
        let done = !!tree(0);
        if (done) block();
        else skip();
        if (answer !== null) return;
        while (tokens[i] === 'else') {
          next();
          const asks = tokens[i] === 'if';
          if (asks) next();
          const yes: boolean = !done && (asks ? !!tree(0) : true);
          if (asks && done) while (tokens[i] !== '{') next();
          if (yes) block();
          else skip();
          if (answer !== null) return;
          done ||= yes;
        }
        return;
      }
      let name = t === 'let' ? next() : t;
      let part = '';
      if (tokens[i] === '.') {
        next();
        part = next();
      } else if (tokens[i] === '[') {
        next();
        part = 'xyzw'[tree(0) as number];
        need(']');
      }
      need('=');
      const v = tree(0);
      need(';');
      if (part && PART[part] !== undefined) {
        const to = [...(kept(name) as number[])];
        to[PART[part]] = v as number;
        keep(name, to);
      } else {
        if (part) name = `${name}.${part}`;
        keep(name, v);
      }
    };
    block();
    return { scope, gone, answer, kept };
  }
}
