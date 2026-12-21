// The clouds' resolve's own lines, run in node (the ghost wave): the history's fetch, its surface test and same-surface rule, the
// shares and what the history keeps, taken out of `cloudResolve.ts` word for word (from `const huv = vec2(place)` to the
// `return RESOLVE_OUT(...)` line), and `traceTapsOf`'s body (the composite's and the motion's read), each run over the stand-in of
// TSL's nodes the march's walk runs over (`marchWalk.ts`' `Nd` and `standInMakers`) in the card's float32 or in doubles, with the
// operations the graph hands its rules (`JUMP_NODE`, taken out of `cloudMarch.ts` as written) and the game's own rules
// (`lagrangeWeightsWith`, `youngOf` and kin) from the file the lines are taken from, or the current file's where an older text is
// run. The lines' type words (`: Any`) are taken off; everything else runs as written, so a claim about the fetch is a claim about the
// card's own lines, never a copy of them. Node builds no WGSL, and a name the stand-in lacks throws.
//
// Plain type stripping.
import { readFileSync } from 'node:fs';
import * as RESOLVE from '../../../src/sky/clouds/cloudResolve.ts';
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
    // The history's distances are a nearest picture: a sample reads the texel the place stands in (its edges held).
    sample: (uv: Nd) => ({
      level: (): Nd => {
        const x = Math.min(Math.max(Math.floor(uv.n[0] * p.w), 0), p.w - 1);
        const y = Math.min(Math.max(Math.floor(uv.n[1] * p.h), 0), p.h - 1);
        return k.nv(picGet(p, x, y));
      },
    }),
  });
  const E = k.env;
  return (hl, hd, inp) => {
    const v4 = (a: number[]): Nd => k.nv(a);
    const R = { ru: v4(inp.ru), dc: v4(inp.dc), rd0: v4(inp.rd0), rd1: v4(inp.rd1), rd2: v4(inp.rd2), rf: v4(inp.rf) };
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
