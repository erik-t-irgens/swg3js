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
// four taps fixing them, that it aliases. Its cost at each setting is `gpu({ perf: { gpu: true } })`'s `gpu.compute.hazeMs`,
// the haze volume's compute on the card (`hazeCpuMs` issuing it). Jitter and history (doc 02's third test) are not here: kept as per-cell
// history with the world's reprojection and a reset rule they are Pass 4's far cascade itself (the light and the sum split
// into two kernels, two volumes ping-ponged, the clouds' history lessons), and the bake's jumps must be mended first (Pass 4,
// step 0), or they smear into pulses (booked in `docs/STATUS.md`).
//
// Beside them, the haze floor's comparison switch (19 December), not a look and not a test of the volume's size:
//   - `oldFloor` 0: the fix in force, every cell's ray marched to its own slices' distances past the zero sphere, from the
//     camera's own height; 1 brings back the old floor, the ray stopped at the sphere at world y 0 and the camera held 1 m
//     over it, to compare by eye. Removed at the slider review before Pass 3 ends.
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

/** The dials, each at the shipped volume to start (and the haze floor's comparison switch off: the fix in force). */
export const HAZE_TEST = { blur: 0, grid: 0, depth: AIR_SIZES.haze.depth as number, sub: HAZE_SUB as number, oldFloor: 0 };

/** Their ranges, the sliders' and the console's alike. */
export const HAZE_TEST_RANGE = { blur: [0, 1], grid: [0, HAZE_GRIDS.length - 1], depth: [32, 128], sub: [1, 8], oldFloor: [0, 1] } as const;

/** A count every move adds to, so the tables read the dials again only when one moved. */
export const HAZE_TEST_STATE = { version: 0 };

/**
 * The numbers the haze's compute reads, worked from the dials (into `out`): the columns across and up, the slices and the
 * sub-steps as floats (the loops' bounds and the index's split), each column's width in the view's ndc (`2 / columns`),
 * and the four-tap switch. At the dials' starts every one is today's literal: 32, 32, 32, 2, 1/16, 1/16, 0. Beside them the
 * haze floor's comparison switch (`oldFloor`, 1 the old floor back, 0 the fix).
 */
export function hazeTestInto(out: { cols: number; rows: number; slices: number; sub: number; stepX: number; stepY: number; blur: number; oldFloor: number }): void {
  const g = HAZE_GRIDS[HAZE_TEST.grid] ?? HAZE_GRIDS[0];
  out.cols = g[0];
  out.rows = g[1];
  out.slices = HAZE_TEST.depth;
  out.sub = HAZE_TEST.sub;
  out.stepX = 2 / g[0];
  out.stepY = 2 / g[1];
  out.blur = HAZE_TEST.blur > 0.5 ? 1 : 0;
  out.oldFloor = HAZE_TEST.oldFloor > 0.5 ? 1 : 0;
}

/**
 * Whether the size dials and the four taps stand at today's volume (the probe reads the volume at its shipped size only).
 * The haze floor's switch moves no size and is not counted: the probe says which floor it read (`readHaze`'s `oldFloor`).
 */
export function hazeTestAtStart(): boolean {
  const g = HAZE_GRIDS[HAZE_TEST.grid] ?? HAZE_GRIDS[0];
  return HAZE_TEST.blur === 0 && g[0] === AIR_SIZES.haze.width && g[1] === AIR_SIZES.haze.height && HAZE_TEST.depth === AIR_SIZES.haze.depth && HAZE_TEST.sub === HAZE_SUB;
}

/**
 * The dials moved as the console writes them (`{ blur, grid, depth, sub, oldFloor }`): each held to its range and to whole steps
 * (`depth` to a multiple of 32), words for anything held or refused.
 */
export function tuneHazeTest(o: unknown): string[] {
  const said: string[] = [];
  if (!o || typeof o !== 'object') return ['haze: { blur, grid, depth, sub, oldFloor }'];
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (!(k in HAZE_TEST_RANGE)) {
      said.push(`haze.${k}: no such dial (blur, grid, depth, sub, oldFloor)`);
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
  return { blur: HAZE_TEST.blur, columns: `${g[0]} by ${g[1]}`, slices: HAZE_TEST.depth, subSteps: HAZE_TEST.sub, atStart: hazeTestAtStart(), oldFloor: HAZE_TEST.oldFloor, floor: HAZE_TEST.oldFloor > 0.5 ? 'the old floor: each ray stopped at the zero sphere, the camera held 1 m over it (the comparison switch on)' : "the fix: each ray marched to its own slices' distances past the zero sphere, from the camera's own height (the comparison switch off)", history: "Pass 4's far cascade (not a test dial here: per-cell history with the world's reprojection and a reset rule is that cascade's own build)" };
}
