// The clouds' composite's sum run from its own lines (the see-through wave, 20 December; row 16e's `cloudThrough.test.ts` ran its two
// lines so, and the wave's `cloudSee.test.ts` runs the five that make it now): the lines are taken out of a `cloudMarch.ts` text word
// for word (`tslLines`) and run over `tslRun.ts`' stand-in of TSL's vectors, in doubles or with every operation rounded to a single
// float as the card rounds it. The see-through wave's split (`const front = `) runs the game's own `seeFrontOf` over the stand-in, as
// the card runs it over `SHAPE_NODE`. An older text (row 16e's base, the cabin wave's commit) holds two lines, `const solid = ` and
// `const outC = `, which read none of the wave's inputs; both kinds are run by one call. Small fixes 2 (item 4) added three lines for
// the camera under water (`const sunk = ` and the two `.assign`s that read it), run where a text holds them, CT.w the pixel's `under`.
// Plain type stripping.
import { seeFrontOf } from '../../../src/sky/clouds/cloudTune.ts';
import type { ShapeOps } from '../../../src/sky/clouds/cloudShape.ts';
import { TslV, tslLines, tslMakers, tslRun } from './tslRun.ts';

/** One pixel of the composite: the haze pass's picture `c`, the layer `s` [r, g, b, a], its world share's light `w` and alpha `inv`
 * (the nearest see-through thing's 1/d in kilometres), what gets through the cloud `tc`, the cloud's light `cloud`, its mean distance
 * `meanD` (metres) and the see-through band `band` (metres, CT.z). */
export interface CompositePixel {
  c: ArrayLike<number>;
  s: ArrayLike<number>;
  w: ArrayLike<number>;
  tc: number;
  cloud: ArrayLike<number>;
  inv: number;
  meanD: number;
  band: number;
  /** Small fixes 2, item 4: the camera below the water's surface (the composite's CT.w), 1 or 0; 0 where left out. */
  under?: number;
}

/** The composite's sum of one pixel into `out` [r, g, b]. */
export type CompositeSum = (p: CompositePixel, out: number[]) => void;

/** The see-through wave's lines of the sum, in their order. */
const SEE_LINES: readonly string[] = ['const solid = ', 'const laid = ', 'const front = ', 'const cover = ', 'const outC = '];
/** Small fixes 2's (item 4, under water): the see-through wave's five with the under-water lines among them, in their order. */
const UNDER_LINES: readonly string[] = ['const sunk = ', 'wv.assign(select(sunk', 'const solid = ', 'const laid = ', 'const front = ', 'front.assign(select(sunk', 'const cover = ', 'const outC = '];
/** An older text's (row 16e's and wave 1's). */
const OLD_LINES: readonly string[] = ['const solid = ', 'const outC = '];

/** The composite graph's text in a `cloudMarch.ts` text (its line ends git's). */
export function compositeText(src: string): string {
  const s = src.replace(/\r\n/g, '\n');
  const at = s.indexOf('export function compositeGraph(');
  if (at < 0) throw new Error('no compositeGraph in the source');
  return s.slice(at, s.indexOf('\n}\n', at));
}

/** The shape's operations over the stand-in (`SHAPE_NODE`'s, `cloudMarch.ts`: three's `clamp(a, 0, 1)` is max then min, exact). */
function shapeOps(T: ReturnType<typeof tslMakers>): ShapeOps<TslV> {
  return {
    k: (v) => T.float(v),
    add: (a, b) => a.add(b),
    sub: (a, b) => a.sub(b),
    mul: (a, b) => a.mul(b),
    div: (a, b) => a.div(b),
    min: (a, b) => T.min(a, b),
    max: (a, b) => T.max(a, b),
    pow: () => {
      throw new Error('compositeRun: no pow in the composite');
    },
    clamp01: (a) => T.min(T.max(a, 0), 1),
    smoothstep: () => {
      throw new Error('compositeRun: no smoothstep in the composite');
    },
    mix: () => {
      throw new Error('compositeRun: no mix in the composite');
    },
  };
}

/** The composite's sum out of a `cloudMarch.ts` text, its own lines, in doubles or single floats. */
export function compositeOf(src: string, single: boolean): CompositeSum {
  const g = compositeText(src);
  const starts = g.includes('const sunk = ') ? UNDER_LINES : g.includes('const laid = ') ? SEE_LINES : OLD_LINES;
  const body = `${tslLines(g, starts as string[])}\nreturn outC;`;
  const T = tslMakers(single);
  const S = shapeOps(T);
  return (p, out) => {
    const r = tslRun(body, {
      max: T.max,
      vec3: T.vec3,
      vec4: T.vec4,
      float: T.float,
      abs: T.abs,
      select: T.select,
      seeFrontOf,
      SHAPE_NODE: S,
      c: T.vec4(p.c[0], p.c[1], p.c[2], 1),
      sv: T.vec4(p.s[0], p.s[1], p.s[2], p.s.length > 3 ? p.s[3] : 1),
      Tc: T.float(p.tc),
      cloud: T.vec3(p.cloud[0], p.cloud[1], p.cloud[2]),
      wv: T.vec3(p.w[0], p.w[1], p.w[2]),
      seeInv: T.float(p.inv),
      meanD: T.float(p.meanD),
      CT: T.vec4(0, 0, p.band, p.under ?? 0),
    });
    if (!(r instanceof TslV) || r.n.length !== 3) throw new Error("the composite's sum is not a vec3");
    for (let i = 0; i < 3; i++) out[i] = r.n[i];
  };
}

/** Whether a text's composite is the see-through wave's (its five lines). */
export function isSeeComposite(src: string): boolean {
  return compositeText(src).includes('const laid = ');
}
