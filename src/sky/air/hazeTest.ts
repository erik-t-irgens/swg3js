// The haze volume's test dials (small fixes 1, item 4; the cloud-light handoff's doc 02, part 2, and doc 06's H1 to H4): dev
// dials that measure what Pass 4's far cascade needs, each at the shipped volume to start (`airApi.ts`' `AIR_SIZES.haze` and
// `HAZE_SUB`), so the picture is today's until one moves.
//   - `blur` 0: the clouds' shadow read at one point a sub-step, today's; 1 reads it at four points across the cell's own
//     footprint (a rotated square, the cell's width and height there) and takes their mean (doc 02's footprint test):
//     aliasing, if the blocks and the shimmer go;
//   - `grid` 0: the volume's columns, 0 the shipped 32 by 32, then 64 by 36, 96 by 54 and 128 by 72 (the screen's shape);
//   - `depth` 32: its slices along the view, the shipped 32;
//   - `sub` 2: sub-steps between two slices, the shipped 2.
// The last three are doc 02's resolution test: only a bigger volume fixing the blocks says the volume is under-resolved; the
// four taps fixing them, that it aliases. Its cost at each setting is the frame report's `air` pass on the card (the air's
// tables, the haze volume's compute among them). Jitter and history (doc 02's third test) are not here: kept as per-cell history
// with the world's reprojection and a reset rule they are Pass 4's far cascade itself (the light and the sum split into two
// kernels, two volumes ping-ponged, the clouds' history lessons), and the bake's jumps must be mended first (Pass 4, step 0),
// or they smear into pulses (booked in `docs/STATUS.md`).
//
// No DOM and no shading language: the volume's numbers the compute reads are worked here, so the node test holds the dials'
// starts to the shipped constants to the bit.
import { AIR_SIZES, HAZE_SUB } from './airApi.ts';

/** The columns a `grid` step gives: the shipped volume's, then the handoff's three in the screen's 16 by 9. */
export const HAZE_GRIDS: readonly (readonly [number, number])[] = [
  [AIR_SIZES.haze.width, AIR_SIZES.haze.height],
  [64, 36],
  [96, 54],
  [128, 72],
];

/** The dials, each at the shipped volume to start. */
export const HAZE_TEST = { blur: 0, grid: 0, depth: AIR_SIZES.haze.depth as number, sub: HAZE_SUB as number };

/** Their ranges, the sliders' and the console's alike. */
export const HAZE_TEST_RANGE = { blur: [0, 1], grid: [0, HAZE_GRIDS.length - 1], depth: [32, 128], sub: [1, 8] } as const;

/** A count every move adds to, so the tables read the dials again only when one moved. */
export const HAZE_TEST_STATE = { version: 0 };

/**
 * The numbers the haze's compute reads, worked from the dials (into `out`): the columns across and up, the slices and the
 * sub-steps as floats (the loops' bounds and the index's split), each column's width in the view's ndc (`2 / columns`),
 * and the four-tap switch. At the dials' starts every one is today's literal: 32, 32, 32, 2, 1/16, 1/16, 0.
 */
export function hazeTestInto(out: { cols: number; rows: number; slices: number; sub: number; stepX: number; stepY: number; blur: number }): void {
  const g = HAZE_GRIDS[HAZE_TEST.grid] ?? HAZE_GRIDS[0];
  out.cols = g[0];
  out.rows = g[1];
  out.slices = HAZE_TEST.depth;
  out.sub = HAZE_TEST.sub;
  out.stepX = 2 / g[0];
  out.stepY = 2 / g[1];
  out.blur = HAZE_TEST.blur > 0.5 ? 1 : 0;
}

/** Whether every dial stands at today's volume (the probe reads the volume at its shipped size only). */
export function hazeTestAtStart(): boolean {
  const g = HAZE_GRIDS[HAZE_TEST.grid] ?? HAZE_GRIDS[0];
  return HAZE_TEST.blur === 0 && g[0] === AIR_SIZES.haze.width && g[1] === AIR_SIZES.haze.height && HAZE_TEST.depth === AIR_SIZES.haze.depth && HAZE_TEST.sub === HAZE_SUB;
}

/**
 * The dials moved as the console writes them (`{ blur, grid, depth, sub }`): each held to its range and to whole steps
 * (`depth` to a multiple of 32), words for anything held or refused.
 */
export function tuneHazeTest(o: unknown): string[] {
  const said: string[] = [];
  if (!o || typeof o !== 'object') return ['haze: { blur, grid, depth, sub }'];
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (!(k in HAZE_TEST_RANGE)) {
      said.push(`haze.${k}: no such dial (blur, grid, depth, sub)`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`haze.${k}: not a number`);
      continue;
    }
    const r = HAZE_TEST_RANGE[k as keyof typeof HAZE_TEST_RANGE];
    let h = Math.round(v < r[0] ? r[0] : v > r[1] ? r[1] : v);
    if (k === 'depth') h = Math.max(32, Math.round(h / 32) * 32);
    if (h !== v) said.push(`haze.${k} held to ${h}`);
    (HAZE_TEST as Record<string, number>)[k] = h;
  }
  HAZE_TEST_STATE.version++;
  return said;
}

/** The dials in words, for the console (the air tables' report, `sky().air.tables` and `sky().air.run`'s `tables`). */
export function hazeTestWords(): Record<string, unknown> {
  const g = HAZE_GRIDS[HAZE_TEST.grid] ?? HAZE_GRIDS[0];
  return { blur: HAZE_TEST.blur, columns: `${g[0]} by ${g[1]}`, slices: HAZE_TEST.depth, subSteps: HAZE_TEST.sub, atStart: hazeTestAtStart(), history: "Pass 4's far cascade (not a test dial here: per-cell history with the world's reprojection and a reset rule is that cascade's own build)" };
}
