// What a frame draws, by pass and by kind: the counting half of `__debug.gpu({ perf })`'s second window. The world pass is the
// frame's biggest part, and this says how much of it is the far ground, the near ground, the plants, the buildings, the
// people, the ships and the sky.
//
// Two halves, both pure (no renderer, so a test drives them over three's own drawing pipeline):
//   - `kindOfDrawn`: which kind a drawn thing is, from the nearest thing over it that says so: a root the game handed over
//     (`World.drawnKinds`, the movers' list), else a mark or a name the thing was hung with;
//   - `KindCounts`: five numbers a kind and pass, and the pass now drawing, kept as a stack since three draws a sun cascade
//     inside the world pass.
// Fed by wrappers that stand only while a count runs (`installCounters` in `framePerf.ts`): an ordinary frame meets none of it.

import type { DrawKind } from '../gpuSwitch.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The kinds in the order the report gives them. */
export const DRAW_KINDS: readonly DrawKind[] = ['far ground', 'near ground', 'plants', 'buildings and props', 'people', 'ships and vehicles', 'sky and water', 'the rest'];

/**
 * What is counted of each kind in each pass. `draws`: draws three issued itself. `looked over`: things not hidden that the walk
 * before a pass went into (a group counts, as a mesh does). `shared` and `full`: how many had what they share with others
 * written again, or everything of theirs. `in bundles`: things drawn by playing back a recorded bundle, which are in no `draws`.
 */
export const KIND_COLUMNS = ['draws', 'looked over', 'shared', 'full', 'in bundles'] as const;
export const COUNT_DRAWS = 0;
export const COUNT_LOOKED = 1;
export const COUNT_SHARED = 2;
export const COUNT_FULL = 3;
export const COUNT_BUNDLED = 4;
const NCOL = KIND_COLUMNS.length;

/** The rooms' layer (`INTERIOR_LAYER`, `portalRender.ts`; `gpuDraw.test.ts` holds the two to one number). */
export const ROOMS_LAYER = 1;

/** The names things are hung with, where no root of the game's stands over them: the first that fits is the kind. */
const NAMED: readonly (readonly [RegExp, DrawKind])[] = [
  [/^(?:flora|grass|far cards?|trees)\b/, 'plants'],
  [/^(?:water:|lava:|sky body|night: |night sky$|death star)/, 'sky and water'],
  [/^(?:landmark$|level:|door:|shadow batch$|tier bundle$)/, 'buildings and props'],
];

/** What a thing says of itself: the casters' stamp every placed piece and plant carries, else its name. */
function markOf(o: Any): DrawKind | null {
  const u = o.userData;
  if (u) {
    // A placed piece that is flora carries both marks: the plants' is asked first.
    if (u.casterFlora === true || typeof u.casterSize === 'number') return 'plants';
    if (typeof u.casterRadius === 'number') return 'buildings and props';
  }
  const name: string = o.name;
  if (name) for (const [is, kind] of NAMED) if (is.test(name)) return kind;
  return null;
}

/** The nearest word on a thing's kind, its own first and then each parent's; null where nothing over it says. */
function said(o: Any, roots: ReadonlyMap<object, DrawKind>, seen: Map<object, DrawKind | null>): DrawKind | null {
  const had = seen.get(o);
  if (had !== undefined) return had;
  const k = roots.get(o) ?? markOf(o) ?? (o.parent ? said(o.parent, roots, seen) : null);
  seen.set(o, k);
  return k;
}

/**
 * The kind of a drawn thing. What nothing speaks for is a building's own room where it stands on the rooms' layer alone (the
 * cells carry no mark), and the rest otherwise: particles, ropes, the effects' own quads. `seen` is one count's own.
 */
export function kindOfDrawn(o: Any, roots: ReadonlyMap<object, DrawKind>, seen: Map<object, DrawKind | null>): DrawKind {
  const k = said(o, roots, seen);
  if (k !== null) return k;
  return o.layers?.mask === 1 << ROOMS_LAYER ? 'buildings and props' : 'the rest';
}

/** One count: five numbers a kind and pass, from `enter` and `leave` round each render and `add` for each thing. */
export class KindCounts {
  /** Hidden things the walks met and went no further into, over every pass, by kind: each costs a call and no more. */
  private readonly hidden = new Float64Array(DRAW_KINDS.length);
  private readonly roots: ReadonlyMap<object, DrawKind>;
  private readonly seen = new Map<object, DrawKind | null>();
  private readonly passes = new Map<string, Float64Array>();
  private readonly stack: string[] = [];

  constructor(roots: ReadonlyMap<object, DrawKind>) {
    this.roots = roots;
  }

  /** A render begins, inside whichever was running. The effects' many passes are one row: their kinds are all one. */
  enter(pass: string): void {
    this.stack.push(pass.startsWith('chain: ') ? 'effects' : pass);
  }

  leave(): void {
    this.stack.pop();
  }

  /** One thing counted under the pass now drawing; with none running it is a walk that makes programs ready. */
  add(o: Any, column: number): void {
    const pass = this.stack.length ? this.stack[this.stack.length - 1] : 'making ready';
    let row = this.passes.get(pass);
    if (!row) this.passes.set(pass, (row = new Float64Array(DRAW_KINDS.length * NCOL)));
    row[DRAW_KINDS.indexOf(o ? kindOfDrawn(o, this.roots, this.seen) : 'the rest') * NCOL + column]++;
  }

  /** One hidden thing met by a walk. */
  hide(o: Any): void {
    this.hidden[DRAW_KINDS.indexOf(kindOfDrawn(o, this.roots, this.seen))]++;
  }

  /** The sum of a column over every pass and kind, unrounded: what must be the renderer's own whole. */
  sum(column: number): number {
    let s = 0;
    for (const row of this.passes.values()) for (let i = column; i < row.length; i += NCOL) s += row[i];
    return s;
  }

  /** The means a frame: each pass by kind (a kind with nothing in a pass left out), every pass together by kind, the whole, and the hidden things. */
  report(frames: number): { columns: readonly string[]; passes: Record<string, Record<string, number[]>>; kinds: Record<string, number[]>; whole: number[]; hidden: number; hiddenKinds: Record<string, number> } {
    const n = Math.max(1, frames);
    const mean = (a: ArrayLike<number>, at: number): number[] => Array.from({ length: NCOL }, (_, c) => Number((a[at + c] / n).toFixed(1)));
    const all = new Float64Array(DRAW_KINDS.length * NCOL);
    const byKind = (row: Float64Array): Record<string, number[]> => {
      const out: Record<string, number[]> = {};
      const sum = new Float64Array(NCOL);
      DRAW_KINDS.forEach((kind, k) => {
        let any = false;
        for (let c = 0; c < NCOL; c++) {
          sum[c] += row[k * NCOL + c];
          if (row[k * NCOL + c]) any = true;
        }
        if (any) out[kind] = mean(row, k * NCOL);
      });
      out.whole = mean(sum, 0);
      return out;
    };
    const passes: Record<string, Record<string, number[]>> = {};
    // The passes that look over the most first: a table read from the top.
    const weight = (row: Float64Array): number => row.reduce((a, v) => a + v, 0);
    for (const [name, row] of [...this.passes].sort((a, b) => weight(b[1]) - weight(a[1]))) {
      passes[name] = byKind(row);
      for (let i = 0; i < row.length; i++) all[i] += row[i];
    }
    const { whole, ...kinds } = byKind(all);
    const hiddenKinds: Record<string, number> = {};
    DRAW_KINDS.forEach((kind, k) => {
      if (this.hidden[k]) hiddenKinds[kind] = Number((this.hidden[k] / n).toFixed(1));
    });
    return { columns: KIND_COLUMNS, passes, kinds, whole, hidden: Number((this.hidden.reduce((a, v) => a + v, 0) / n).toFixed(1)), hiddenKinds };
  }
}
