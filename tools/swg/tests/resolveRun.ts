// The clouds' resolve's own lines, run in node (the ghost wave): the history's fetch, its surface test and same-surface rule, the
// shares and what the history keeps, taken out of `cloudResolve.ts` word for word (from `const huv = vec2(place)` to the
// `return RESOLVE_OUT(...)` line), and `traceTapsOf`'s body (the composite's and the motion's read), each run over the stand-in of
// TSL's nodes the march's walk runs over (`marchWalk.ts`' `Nd` and `standInMakers`) in the card's float32 or in doubles, with the
// operations the graph hands its rules (`JUMP_NODE`, taken out of `cloudMarch.ts` as written) and the game's own rules
// (`lagrangeWeightsWith`, `youngOf` and kin) from the file the lines are taken from, or the current file's where an older text is
// run. The lines' type words (`: Any`) are taken off; everything else runs as written, so a claim about the fetch is a claim about the
// card's own lines, never a copy of them. The whole file's two graphs run the same way (`graphsOf`, the give-way's sizes), from the
// screen's place to the answer. Node builds no WGSL, and a name the stand-in lacks throws.
//
// Plain type stripping.
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import * as THREE from 'three';
import * as RESOLVE from '../../../src/sky/clouds/cloudResolve.ts';
import { CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { Nd, marchLiteralOf, refusing } from './marchWalk.ts';

const root = new URL('../../../', import.meta.url);
/** A file of the game as written, line ends made plain. */
export const gameText = (p: string): string => readFileSync(new URL(p, root), 'utf8').replace(/\r\n/g, '\n');
/** `cloudResolve.ts` as it stands. */
export const RESOLVE_TEXT = gameText('src/sky/clouds/cloudResolve.ts');

/** A history picture for the stand-in: `w` by `h` texels of four numbers each, rows from the top; `load` at a whole place. */
export interface Pic {
  w: number;
  h: number;
  /** Four numbers a texel, row after row. */
  d: Float64Array;
}
export const newPic = (w: number, h: number): Pic => ({ w, h, d: new Float64Array(w * h * 4) });
export const picSet = (p: Pic, x: number, y: number, v: readonly number[]): void => {
  for (let i = 0; i < 4; i++) p.d[(y * p.w + x) * 4 + i] = v[i];
};
export const picGet = (p: Pic, x: number, y: number): number[] => {
  const o = (y * p.w + x) * 4;
  return [p.d[o], p.d[o + 1], p.d[o + 2], p.d[o + 3]];
};

/** One arithmetic's makers (by name) and the graph's operations over them (`JUMP_NODE` as written, `o`). */
export interface Kit {
  single: boolean;
  env: Record<string, unknown>;
  nv: (v: number[], flag?: boolean) => Nd;
}
const OPS_TEXT = `const SHAPE_NODE = ${marchLiteralOf('SHAPE_NODE')};\nreturn ${marchLiteralOf('JUMP_NODE')};`;
/** The makers the resolve's tail and `traceTapsOf` call, and those `JUMP_NODE`'s operations are made of; none refused. */
const MAKER_NAMES = ['float', 'vec2', 'vec3', 'vec4', 'ivec2', 'floor', 'ceil', 'abs', 'log2', 'exp2', 'min', 'max', 'pow', 'clamp', 'smoothstep', 'mix', 'length', 'select', 'If'];
function kitOf(single: boolean): Kit {
  const made = refusing(single, MAKER_NAMES, []);
  const env: Record<string, unknown> = Object.fromEntries(MAKER_NAMES.map((k, i) => [k, made[i]]));
  const names = ['float', 'min', 'max', 'pow', 'clamp', 'smoothstep', 'mix', 'floor', 'ceil', 'abs', 'log2', 'exp2', 'select'];
  env.o = new Function(...names, OPS_TEXT)(...names.map((k) => env[k]));
  return { single, env, nv: (v, flag = false) => new Nd(v, single, flag) };
}
/** The two arithmetics: the card's float32 and doubles. */
export const KITS: Kit[] = [kitOf(true), kitOf(false)];

// ------------------------------------------------------------------------------------------------ the resolve's tail
/** What the resolve's tail reads beside the history: the frame's numbers and this pixel's new value, as the graph has them there. */
export interface TailIn {
  /** The history's place (u, v; rows from the top). */
  place: [number, number];
  /** This pixel's ray end now, kilometres. */
  re: number;
  /** The new value's light (rgba) and distances (its mean, its point, its drift x and z), the share of it from rays that met fog. */
  C: number[];
  CB: number[];
  nearFog: number;
  /** Whether this pixel was marched this frame, and whether its place stood in front of last frame's camera. */
  fresh: boolean;
  front: boolean;
  /** The reuse's lanes (`CloudReuseUniforms`' vectors), four numbers each. */
  ru: number[];
  dc: number[];
  rd0: number[];
  rd1: number[];
  rd2: number[];
  rf: number[];
  /** The size last frame's history was drawn at (`pt.zw`): the history pictures' own, the default, or the part of them it took. */
  drawnAt?: [number, number];
  /** The ratio of this frame's pre-exposure to last frame's (1 where it stood). */
  pre?: number;
  /**
   * The scene's motion (x and y: this frame's place in normalised device coordinates less last frame's, `motion.ts`), a picture the
   * scene's size, read only where the same-surface rule copies; none (the default) where the scene carries none, as the graph is
   * built with none, where every copy counts. With it, `st`: this pixel's own texture coordinate, its texel's middle.
   */
  mot?: Pic | null;
  st?: [number, number];
}
export interface TailOut {
  light: number[];
  dist: number[];
}
/** The lines of a resolve text from the place to its answer (comments kept, as they do not run), type words off. */
export function tailLinesOf(text: string): string {
  const fn = text.indexOf('export function resolveGraph(');
  const a = text.indexOf("const huv = vec2(place).toVar('swgCloudRHuv');", fn);
  const b = text.indexOf('return RESOLVE_OUT(', a);
  if (fn < 0 || a < 0 || b < 0) throw new Error("no resolve tail in the text");
  const end = text.indexOf('\n', b);
  return text.slice(a, end).replace(/: Any\[\]/g, '').replace(/: Any\b/g, '');
}
/** The rules a resolve text's tail calls, and every name its lines read. */
const TAIL_NAMES = ['place', 'size', 'o', 'hl', 'hd', 'mot', 'st', 'm0', 'R', 're', 'world', 'CB', 'C', 'fresh', 'nearFog', 'preRatioNode', 'RESOLVE_OUT', 'DIST_UNIT', 'SAME_SURFACE_ORDER', 'lagrangeWeightsWith', 'windShareOf', 'freshShareOf', 'farFreshOf', 'staleShareOf', 'nearFogShareOf', 'fetchSwitchesOf', 'movedOf', 'youngOf', 'youngKeptOf', 'float', 'vec2', 'vec3', 'vec4', 'ivec2', 'floor', 'abs', 'max', 'min', 'mix', 'clamp', 'length', 'select', 'If'];
/** A runner of a resolve text's tail in one arithmetic, built once: hand it the two history pictures and the pixel's numbers. */
export function tailRunner(text: string, k: Kit): (hl: Pic, hd: Pic, inp: TailIn) => TailOut {
  const run = new Function(...TAIL_NAMES, tailLinesOf(text)) as (...a: unknown[]) => { light: Nd; dist: Nd };
  const tex = (p: Pic): unknown => ({
    load: (at: Nd): Nd => {
      const x = Math.min(Math.max(at.n[0], 0), p.w - 1);
      const y = Math.min(Math.max(at.n[1], 0), p.h - 1);
      return k.nv(picGet(p, x, y));
    },
    // (A text of before the clouds' picture could be a part of its target reads the history's distances by `sample`, compiled to a nearest
    // read: the texel of the whole texture the place stands in, its edges held, the place times the size in the kit's own arithmetic, as
    // three's WGSL writes it.)
    sample: (uv: Nd) => ({
      level: (): Nd => {
        const at = uv.mul(k.nv([p.w, p.h])).n;
        const x = Math.min(Math.max(Math.floor(at[0]), 0), p.w - 1);
        const y = Math.min(Math.max(Math.floor(at[1]), 0), p.h - 1);
        return k.nv(picGet(p, x, y));
      },
    }),
  });
  const E = k.env;
  return (hl, hd, inp) => {
    const v4 = (a: number[]): Nd => k.nv(a);
    const drawnAt = inp.drawnAt ?? [hl.w, hl.h];
    const R = { ru: v4(inp.ru), dc: v4(inp.dc), pt: v4([0, 0, drawnAt[0], drawnAt[1]]), rd0: v4(inp.rd0), rd1: v4(inp.rd1), rd2: v4(inp.rd2), rf: v4(inp.rf) };
    const mot = inp.mot ?? null;
    const out = run(
      k.nv([inp.place[0], inp.place[1]]),
      k.nv([hl.w, hl.h]),
      E.o,
      tex(hl),
      tex(hd),
      mot === null ? null : tex(mot),
      k.nv(inp.st ?? inp.place),
      // (The march's kept vectors as the tail reads them: the scene's size in p1.zw, the motion picture's, else the trace's.)
      { p1: k.nv([0, 0, mot === null ? hl.w : mot.w, mot === null ? hl.h : mot.h]) },
      R,
      k.nv([inp.re]),
      { front: k.nv([inp.front ? 1 : 0], true) },
      v4(inp.CB),
      v4(inp.C),
      k.nv([inp.fresh ? 1 : 0], true),
      k.nv([inp.nearFog]),
      () => k.nv([inp.pre ?? 1]),
      (light: Nd, dist: Nd) => ({ light, dist }),
      RESOLVE.DIST_UNIT,
      RESOLVE.SAME_SURFACE_ORDER,
      RESOLVE.lagrangeWeightsWith,
      RESOLVE.windShareOf,
      RESOLVE.freshShareOf,
      RESOLVE.farFreshOf,
      RESOLVE.staleShareOf,
      RESOLVE.nearFogShareOf,
      RESOLVE.fetchSwitchesOf,
      RESOLVE.movedOf,
      RESOLVE.youngOf,
      RESOLVE.youngKeptOf,
      E.float,
      E.vec2,
      E.vec3,
      E.vec4,
      E.ivec2,
      E.floor,
      E.abs,
      E.max,
      E.min,
      E.mix,
      E.clamp,
      E.length,
      E.select,
      E.If,
    );
    return { light: out.light.n.slice(), dist: out.dist.n.slice() };
  };
}

// ------------------------------------------------------------------------------------------------ the whole resolve and motion
/**
 * A picture a graph reads: `at` answers the four numbers of a whole place (the caller holds it to the texture, and may count or refuse
 * one outside the part it drew).
 */
export interface Tex {
  at(x: number, y: number): readonly number[];
  w: number;
  h: number;
}
/** A mat3 (column major, as three keeps it) in a kit's arithmetic: a vector through it, and its transpose. */
class Mat3 {
  e: number[];
  k: Kit;
  constructor(e: ArrayLike<number>, k: Kit) {
    this.e = Array.from(e, (v) => (k.single ? Math.fround(v) : v));
    this.k = k;
  }
  mul(v: Nd): Nd {
    const row = (i: number): number => {
      const m = (c: number): Nd => this.k.nv([this.e[c * 3 + i]]).mul(v.part(c));
      return m(0).add(m(1)).add(m(2)).n[0];
    };
    return this.k.nv([row(0), row(1), row(2)]);
  }
  transposed(): Mat3 {
    const e = this.e;
    return new Mat3([e[0], e[3], e[6], e[1], e[4], e[7], e[2], e[5], e[8]], this.k);
  }
}
/** A kept vector or matrix as a graph's node holds it: its numbers as they stand when the graph is made (a frame's, `Graphs`). */
export const kept = (k: Kit, v: unknown): unknown => {
  const m = v as { elements?: ArrayLike<number>; x?: number; y?: number; z?: number; w?: number };
  return m.elements ? new Mat3(m.elements, k) : k.nv([m.x!, m.y!, m.z!, m.w!]);
};
/** The module's two graph makers over the stand-in, each answering its fragment's function: hand it a texture coordinate. */
export interface Graphs {
  /** `low`: the twin drawn for an eye under every cloud. */
  resolve(m0: Record<string, unknown>, u: unknown, s: unknown, low?: boolean): (u: number, v: number) => TailOut;
  motion(m0: Record<string, unknown>, u: unknown, s: unknown): (u: number, v: number) => number[];
}
/**
 * A whole `cloudResolve.ts` text run over the stand-in in one arithmetic: every line of it but its imports, its types off, so the graphs,
 * their shared parts and the rules are the file's own. `texOf` answers the picture behind a texture a source names (a `{ value }` or the
 * texture itself). A graph is made from the kept vectors as they stand at the call, so a frame makes its own.
 */
export function graphsOf(text: string, k: Kit, texOf: (t: unknown) => Tex): Graphs {
  const E = k.env as Record<string, (...a: unknown[]) => Nd>;
  let at: Nd = k.nv([0.5, 0.5]);
  let body: (() => unknown) | null = null;
  /** A graph's fragment is running: a function called in it runs there and then, and its answer is read by name. */
  let running = false;
  const reader = (t: Tex): unknown => ({
    load: (p: Nd): Nd => k.nv(t.at(p.n[0], p.n[1]).slice()),
    sample: (p: Nd) => ({
      level: (): Nd => {
        const at = p.mul(k.nv([t.w, t.h])).n;
        return k.nv(t.at(Math.min(Math.max(Math.floor(at[0]), 0), t.w - 1), Math.min(Math.max(Math.floor(at[1]), 0), t.h - 1)).slice());
      },
    }),
  });
  const TSL: Record<string, unknown> = {
    ...k.env,
    Fn: (f: () => unknown) => () => {
      if (!running) body = f;
      const got = running ? (f() as Record<string, unknown>) : null;
      const out = { toConst: () => out, get: (name: string) => (got === null ? null : got[name]) };
      return out;
    },
    uv: () => at,
    uniform: (v: unknown) => ({ setGroup: () => kept(k, v) }),
    texture: (t: unknown) => reader(texOf(t)),
    transpose: (m: Mat3) => m.transposed(),
    sqrt: (a: Nd) => k.nv(a.n.map(Math.sqrt)),
    normalize: (a: Nd) => a.div(E.length(a)),
    struct: () => (light: Nd, dist: Nd) => ({ light, dist }),
    outputStruct: () => null,
    renderGroup: null,
  };
  const js = stripTypeScriptTypes(text)
    .replace(/^import [^;]*;$/gm, '')
    .replace(/^export \{[^}]*\} from [^;]*;$/gm, '')
    .replace(/^export /gm, '');
  const names = ['THREE', 'TSL', 'chainMaterial', 'graph', 'liveTexture', 'preRatioNode', 'CLOUD_TUNE'];
  const M = new Function(...names, `${js}\nreturn { resolveGraph, motionGraph };`)(THREE, TSL, () => ({}), () => null, (ref: unknown) => reader(texOf(ref)), () => k.nv([1]), CLOUD_TUNE) as Record<string, (...a: unknown[]) => unknown>;
  const made = (make: () => unknown): ((u: number, v: number) => unknown) => {
    body = null;
    make();
    const f = body as (() => unknown) | null;
    if (!f) throw new Error('no fragment in the graph');
    return (u, v) => {
      at = k.nv([u, v]);
      running = true;
      try {
        return f();
      } finally {
        running = false;
      }
    };
  };
  return {
    resolve: (m0, u, s, low = false) => {
      const f = made(() => M.resolveGraph(m0, u, s, E.o, low)) as (u: number, v: number) => { light: Nd; dist: Nd };
      return (x, y) => {
        const out = f(x, y);
        return { light: out.light.n, dist: out.dist.n };
      };
    },
    motion: (m0, u, s) => {
      const f = made(() => M.motionGraph(m0, u, s)) as (u: number, v: number) => Nd;
      return (x, y) => f(x, y).n;
    },
  };
}

// ------------------------------------------------------------------------------------------------ the composite's and the motion's taps
export interface TapsOut {
  tr: number[];
  meanD: number;
  vel: number[];
}
/** `traceTapsOf`'s body out of a resolve text, type words off. */
export function tapsBodyOf(text: string): string {
  const a = text.indexOf('export function traceTapsOf(');
  const open = text.indexOf('{\n', text.indexOf('): {', a) + 4);
  const end = text.indexOf('\n}\n', open);
  if (a < 0 || open < 0 || end < 0) throw new Error('no traceTapsOf in the text');
  return text.slice(open + 2, end).replace(/: Any\b/g, '');
}
/** A runner of a resolve text's `traceTapsOf` in one arithmetic, built once: the trace's two pictures, the pixel's place and distance. */
export function tapsRunner(text: string, k: Kit): (tl: Pic, td: Pic, st: [number, number], distM: number, match: number) => TapsOut {
  const names = ['tl', 'td', 'size', 'st', 'distM', 'match', 'tag', 'DIST_UNIT', 'float', 'vec2', 'vec3', 'vec4', 'ivec2', 'floor', 'abs', 'max', 'clamp', 'select', 'If'];
  const run = new Function(...names, tapsBodyOf(text)) as (...a: unknown[]) => { tr: Nd; meanD: Nd; vel: Nd };
  const tex = (p: Pic): unknown => ({ load: (at: Nd): Nd => k.nv(picGet(p, Math.min(Math.max(at.n[0], 0), p.w - 1), Math.min(Math.max(at.n[1], 0), p.h - 1))) });
  const E = k.env;
  return (tl, td, st, distM, match) => {
    const o = run(tex(tl), tex(td), k.nv([tl.w, tl.h]), k.nv(st), k.nv([distM]), k.nv([match]), 'T', RESOLVE.DIST_UNIT, E.float, E.vec2, E.vec3, E.vec4, E.ivec2, E.floor, E.abs, E.max, E.clamp, E.select, E.If);
    return { tr: o.tr.n.slice(), meanD: o.meanD.n[0], vel: o.vel.n.slice() };
  };
}
