// The empty-air jump (pass 3, the brief "Rays skip empty air", 3 December) moved a ray across air a small picture beside the map proved
// empty, with no density read and no step spent. (The lean round: the jump is out on this branch, the march's walk and dry landing and
// the map's gathering picture, its bound and their rules with it, since 1a's floor raises the budget instead; its history is
// `docs/STATUS.md`'s and `docs/lessons/volumetrics.md`'s, its code the trunk's.) What stays is its operations' form, which the light
// bake's parts (`cloudBake.ts`' `bakePartOf`) are written over.
//
// Pure: the card's graphs (`cloudMarch.ts`' bake reads) and the node tests call these same functions.

import type { ShapeOps } from './cloudShape.ts';

/** The shape's operations and the few more the jump needs (a floor, a ceiling, logs, a choice). */
export interface JumpOps<N> extends ShapeOps<N> {
  floor(a: N): N;
  ceil(a: N): N;
  abs(a: N): N;
  log2(a: N): N;
  exp2(a: N): N;
  /** `b` where `c` stands over a half, else `a`. */
  pick(c: N, a: N, b: N): N;
  /** 1 where `a` stands over `b`, else 0. */
  gt(a: N, b: N): N;
  /**
   * A value kept as worked (the card's variable, so a value read many times is worked once: the landing's five pieces each read the
   * last's point, and written in line their text grew past a megabyte); itself over numbers.
   */
  keep(a: N): N;
}

/** The jump's operations over plain numbers (the node tests'). */
export const JUMP_NUM: JumpOps<number> = {
  k: (v) => v,
  add: (a, b) => a + b,
  sub: (a, b) => a - b,
  mul: (a, b) => a * b,
  div: (a, b) => a / b,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  clamp01: (a) => (a < 0 ? 0 : a > 1 ? 1 : a),
  smoothstep: (e0, e1, x) => {
    const t0 = (x - e0) / (e1 - e0);
    const t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
    return t * t * (3 - 2 * t);
  },
  mix: (a, b, t) => a + (b - a) * t,
  floor: Math.floor,
  ceil: Math.ceil,
  abs: Math.abs,
  log2: Math.log2,
  exp2: (a) => 2 ** a,
  pick: (c, a, b) => (c > 0.5 ? b : a),
  gt: (a, b) => (a > b ? 1 : 0),
  keep: (a) => a,
};
