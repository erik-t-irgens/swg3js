// Row 24a's item 8 (the brief `A:\swg3js\port\pass3-design\shape-rebuild\light-bake.md`): one source for the clouds' shadow, the
// cloud's transmittance toward the light at a point, read the same by a lit fragment and by a compute (`cloudSunNode`), with a
// call-free twin (`cloudSunNum`). Two sources stand side by side for the prototype, picked by "Cloud shadow from" (`from`):
//
//   - **A, the bake's grids** (`from` 1, "the bake"): the light bake's depths picture (`cloudBakeGpu.ts`' `BAKE_PICTURES.depths`),
//     the near grid's R (125 m cells over the central 32 km, a tenth of the light's reach to the reach) where the point stands inside
//     it, the far grid's (500 m over 128 km) past it, eased one into the other over the near grid's last cells, plus the far grid's G
//     (the reach to the top): the depth toward the light from 180 m to the grids' top, at the point's own height. A point under the
//     grids' floor (the lowest band's bottom, on the far lattice) follows the light up to it. Free where the bake runs; reaches 64 km;
//     two filtered taps. The first 180 m along the light is not counted: under the floor no cloud stands there, and a receiver inside a
//     cloud misses its own first 180 m.
//   - **B, the design's map** (`from` 2, "the map", the design's 2.3): 512² cells of 62.5 m over 32 km round the camera, wrapped as
//     the rings are, each marched from the stack's lowest band bottom (`lo`) toward the light through the light form (the bake's own
//     density function, `cloudMarch.ts`' `sunMapCompute`) in `SUN_MAP.steps` steps to the stack's top, keeping the depth to the top
//     and where cloud starts and ends along the line (the front and the back): a sixteenth of the rows a frame, so it is whole every
//     sixteen frames. A point above `lo` takes the share of the depth between its own place on the line and the back, as if the cloud
//     between front and back were even (a Beer shadow map's front and mean): weak between stacked decks. One filtered tap. Past its
//     window (faded over its last cells) the bake's grids take over where they are whole (`cs0.x`), so B's 16 km is not the
//     shadow's reach.
//   - **the client's grey tile** (`from` 0, "the client"): ours off; the ground's and the rings' own tile as before.
//
// Wherever ours is drawn (a source chosen and the clouds drawing) the client's tile gives way (`cloudSunGiveAtViewNode`: the ground
// and the rings read it at each fragment beside their tile's own switch, the share of ours there), so the two never darken one place
// and past ours' reach the tile comes back. With A chosen and the bake's grids not whole (an arrival, a jump, the light handed over
// at dusk, the bake switched off) the map is marched and drawn in A's place until they are (A's fallback is B, not nothing: the
// shadow stays the clouds' own, and B costs only while it is drawn); with neither whole (the map's first sixteen frames) no cloud
// shadow is drawn and the tile still gives way, so the client's never flickers in.
//
// This half is pure (the dials, the frame, the twin, the check's numbers: the WebGL boot loads it through the dials); the card's half,
// the readers' nodes and the map's picture, is `cloudSunGpu.ts`. Every lit program binds both sources' pictures for good (the bake's
// depths and the map, each made once a session and never made again) and reads the source from the uniforms below alone, in the sun
// light's colour node (`src/core/gpu/cloudSunLight.ts`): a picture swapped under one binding reached only the render objects three
// refreshed in full after the swap, never a still or bundled one (`webgpu.md`). The haze volume's compute reads it on its single-
// scattered sunlight alone (`airTables.ts`), so air under a gap glows. Pass 4 moves the colour node's call into its one sun-
// visibility function (the darkest of the solid terms times this) and the cloud leaves the node in that change.
//
// The uniforms are camera-relative and the clouds' pass writes them after the scene is drawn, so the sun's own frame, before anything
// is drawn, moves them onto this frame's camera (`cloudSunHold`, the camera in `SUN_CAM`): a lit fragment reads the map and the grids
// where they are, whatever the speed or the frame rate, and a jump of an eighth of the map stands the source down for that frame (the
// clouds' pass then cuts the map).
//
// Every number lives in kept arrays and vectors (no number is handed to a frame's call, nothing is made); the uniforms start as
// fractions (`webgpu.md`).

import * as THREE from 'three';
import { BAKE_GRIDS, BAKE_N, BAKE_R } from './cloudBake.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4 } from './cloudLayers.ts';


// ------------------------------------------------------------------------------------------------ the dials

/** "Cloud shadow from"'s three words, `CLOUD_SHADOW_TUNE.from`'s values in order. */
export const CLOUD_SHADOW_FROM = ['the client', 'the bake', 'the map'] as const;

/**
 * The clouds' shadow's dials (the debug menu's and the lab's "The clouds' shadow", the console's `clouds({ tune: { shadow } })`).
 */
export const CLOUD_SHADOW_TUNE = {
  /**
   * Where the ground's cloud shadow comes from, for the prototype (his to pick by look; the one not picked goes before the wave
   * closes): 0 the client's grey tile as before, 1 the light bake's grids (A), 2 the design's own map (B). 2 to start, by the
   * brief's rule (A where it stands as near the truth from the ground, else B): under a broken deck B stood nearer at noon and at a
   * low sun (mean |ΔT| 0.010 and 0.039 against A's 0.023 and 0.120, edges 110 and 75 m wide against the truth's 95 and 110 and A's
   * 157 and 268), and in 20 s strips A stepped where B moved as the truth does. B reaches 16 km round the camera, A 64: a storm
   * farther off than B's reach casts nothing in it.
   */
  from: 2,
  /**
   * How dark the clouds' shadow is: the cloud's depth toward the light times this before it is taken as what gets through. 1 to start,
   * the clouds' own depth (the same the clouds light themselves by); more is darker, 0 none.
   */
  strength: 1,
};

/** The dials' ranges (the menu's sliders and the console's clamps). */
export const CLOUD_SHADOW_RANGE: Readonly<Record<keyof typeof CLOUD_SHADOW_TUNE, readonly [number, number]>> = {
  from: [0, 2],
  strength: [0, 3],
};

/** Set the clouds' shadow's dials from the console (`from` takes its number or its words): answers what was refused, in words. */
export function tuneShadow(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (k === 'from') {
      const at = typeof v === 'string' ? (CLOUD_SHADOW_FROM as readonly string[]).indexOf(v) : typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : -1;
      if (at < 0 || at >= CLOUD_SHADOW_FROM.length) {
        said.push(`from wants one of ${CLOUD_SHADOW_FROM.map((w, i) => `${i} or '${w}'`).join(', ')}`);
        continue;
      }
      CLOUD_SHADOW_TUNE.from = at;
      continue;
    }
    if (k === 'strength') {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        said.push('strength wants a number');
        continue;
      }
      const [lo, hi] = CLOUD_SHADOW_RANGE.strength;
      CLOUD_SHADOW_TUNE.strength = v < lo ? lo : v > hi ? hi : v;
      continue;
    }
    said.push(`${k} is not a shadow dial (${Object.keys(CLOUD_SHADOW_TUNE).join(', ')})`);
  }
  return said;
}

// ------------------------------------------------------------------------------------------------ B, the map

/**
 * The design's map (2.3): its cells a side, a cell's size (metres at the clouds' scale 1), the steps a cell's line is marched in, the
 * rows marched a frame (a sixteenth: whole every sixteen frames), the cells at the window's edge it fades out over, the longest line marched
 * (a low sun's line through the stack is cut there), and the density's footprint (the cell). Not dials: where the map's cells stand.
 */
export const SUN_MAP = { n: 512, cell: 62.5, steps: 16, rows: 32, fade: 8, reach: 64_000, footprint: 62.5 } as const;
/** The map's window: a point's cell within this many of the centre's (a filtered tap needs its cell and the next). */
export const SUN_MAP_WINDOW = SUN_MAP.n / 2 - 1.5;
/** The bake's grids' window likewise (`cloudMarch.ts`' `BAKE_WINDOW`), and the cells the near grid eases into the far over, and the far grid fades out over. */
export const SUN_BAKE_WINDOW = BAKE_N / 2 - 1.5;
export const SUN_BAKE_SEAM = 8;
/** A light this little over the horizon casts no cloud shadow (its line through the stack is longer than any grid holds). */
export const SUN_LIGHT_LEAST = 0.02;
/** A step of the map's line holds cloud past this density (its front and its back). */
export const SUN_CLOUD_LEAST = 1e-5;

// ------------------------------------------------------------------------------------------------ the frame's numbers

/**
 * The uniforms every reader takes (single vectors of the render group, written in place, begun as fractions):
 *   cs0 (the bake's grids whole and drawn, 0 or 1: the map's reach eases into them; the camera's height, world metres; unused; the
 *       source drawn: 0 none, 1 the bake, 2 the map): every reader's point is the camera's offset to it (the anchor rule: no place
 *       from the world's middle is handed to the card), the camera's place kept in SUN_IN in doubles;
 *   cs1 (the light's way, unit; the strength);
 *   cs2 (the map's centre cell's x and z less the camera's; its stored column and row);
 *   cs3 (the map's cell; the stack's lowest band bottom and its top, world metres; the client's tile gives way, 0 or 1);
 *   cs4 (the map's rows this dispatch: its first stored row, how many; the window's fade, cells; the longest line marched, metres).
 */
export const SUN_U = {
  cs0: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  cs1: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  cs2: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  cs3: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  cs4: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
};

/**
 * The frame's numbers, written by the caller field by field: [0] the camera's x, [1] its y, [2] its z (world metres), [3] a cut (an
 * arrival, a teleport: 1), [4] the clouds' scale, [5] the stack's lowest band bottom (world m, NaN with no layer drawn), [6] its top,
 * [7..9] the clouds' light way (unit), [10] the bake's grids whole and drawn this frame (1), [11] the clouds drawing this frame (1),
 * [12] the map's compute landed (1), [13] the map marched whatever is drawn (the check's, 1).
 */
export const SUN_IN = new Float64Array(16);
/**
 * The state: [0] 1 from the sun's own frame (`cloudSunHold`) until the clouds' pass writes (nought), [1] the map's rows marched
 * since its last cut, [2] its next row, [3] its centre's lattice column, [4] row, [5] a centre held, [6] its cell, [7..9] the light it was
 * marched for, [10] the map marched last frame (1).
 */
export const SUN_STATE = new Float64Array(12);
/**
 * The frame's work and the counts since the start: [0] the map's first row this frame, [1] its rows (nought: no dispatch), [2] the map
 * whole (1), [3] the source drawn (0 none, 1 the bake, 2 the map), [4] the client's tile gives way (1), [5] frames the bake was drawn,
 * [6] frames the map was, [7] frames none was with ours chosen, [8] frames the client's tile was, [9] the map's cuts, [10] its sweeps,
 * [11] frames held to nought because the clouds did not write.
 */
export const SUN_OUT = new Float64Array(12);

/** The light's way moved more than this cosine's angle in one frame: the map cut (the sun handed to the moon at dusk). */
const SUN_LIGHT_JUMP_COS = Math.cos((2 * Math.PI) / 180);

/**
 * The stack's span into `SUN_IN[5]` and `[6]`: the lowest drawn band's bottom (a layer's base less the map's base spread `spread`)
 * and the highest drawn layer's top (world metres), NaN with none drawn. Reads the stack as packed (`CLOUD_FEED`), as the bake's floor
 * does (`bakeFloorFrame`). Nothing made.
 */
export function sunSpanFrame(stack: Float32Array | Float64Array | null, count: number, spread: number): void {
  const I = SUN_IN;
  I[5] = Number.NaN;
  I[6] = Number.NaN;
  if (!stack) return;
  const V = CLOUD_LAYER_VEC4 * 4;
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < count && i < CLOUD_LAYER_MAX; i++) {
    const o = i * V;
    if (!(stack[o + 7] > 0.5)) continue;
    const b = stack[o] - spread;
    if (b < lo) lo = b;
    if (stack[o + 1] > hi) hi = stack[o + 1];
  }
  if (lo === Number.POSITIVE_INFINITY) return;
  I[5] = lo;
  I[6] = hi;
}

/**
 * One frame of the clouds' shadow (no arguments, no calls but the built-in floor): reads `SUN_IN` and `CLOUD_SHADOW_TUNE`, picks the
 * source drawn, schedules the map's rows where it is marched, and writes `SUN_U` and `SUN_OUT`. Called by the clouds' pass each frame
 * it draws, after the bake's own frame; `cloudSunHold` stands every reader down on a frame it did not.
 */
export function cloudSunFrame(): void {
  const I = SUN_IN;
  const S = SUN_STATE;
  const O = SUN_OUT;
  const u = SUN_U;
  const want = CLOUD_SHADOW_TUNE.from;
  // (The clouds' pass drawing gives the client's tile way whatever stands; a stack of layers drawn is what casts ours.)
  const passOn = I[11] > 0.5;
  const drawing = passOn && I[5] === I[5];
  const lightUp = I[8] > SUN_LIGHT_LEAST;
  S[0] = 0;
  // The map marched this frame (its compute landed): B chosen, or A chosen with the bake's grids not whole (its fallback), or the check's.
  const mapWanted = drawing && lightUp && I[12] > 0.5 && (want === 2 || (want === 1 && !(I[10] > 0.5)) || I[13] > 0.5);
  const sc = I[4] > 0 ? I[4] : 1;
  const cell = SUN_MAP.cell * sc;
  const ci = Math.floor(I[0] / cell);
  const cj = Math.floor(I[2] / cell);
  O[1] = 0;
  if (mapWanted) {
    // A cut: an arrival or a teleport, no frame marched before (old rows are another time's), the cell's size moved (the clouds'
    // scale), a move of an eighth of the map in a frame, the light handed over.
    const lc = S[7] * I[7] + S[8] * I[8] + S[9] * I[9];
    const di = ci > S[3] ? ci - S[3] : S[3] - ci;
    const dj = cj > S[4] ? cj - S[4] : S[4] - cj;
    const cut = I[3] > 0.5 || S[10] < 0.5 || S[5] < 0.5 || S[6] !== cell || di * 8 >= SUN_MAP.n || dj * 8 >= SUN_MAP.n || lc < SUN_LIGHT_JUMP_COS;
    if (cut) {
      S[1] = 0;
      O[9] += 1;
    }
    O[0] = S[2];
    O[1] = SUN_MAP.rows;
    let next = S[2] + SUN_MAP.rows;
    if (next >= SUN_MAP.n) {
      next -= SUN_MAP.n;
      O[10] += 1;
    }
    S[2] = next;
    S[1] += SUN_MAP.rows;
    if (S[1] > SUN_MAP.n) S[1] = SUN_MAP.n;
    S[3] = ci;
    S[4] = cj;
    S[5] = 1;
    S[6] = cell;
    S[7] = I[7];
    S[8] = I[8];
    S[9] = I[9];
    S[10] = 1;
  } else S[10] = 0;
  // The map is whole once a whole sweep has been marched since its cut, and only while it is marched.
  const mapWhole = mapWanted && S[1] >= SUN_MAP.n;
  O[2] = mapWhole ? 1 : 0;
  let src = 0;
  if (drawing && lightUp) {
    if (want === 1 && I[10] > 0.5) src = 1;
    else if (want !== 0 && mapWhole) src = 2;
  }
  const give = passOn && want !== 0 ? 1 : 0;
  O[3] = src;
  O[4] = give;
  if (src === 1) O[5] += 1;
  else if (src === 2) O[6] += 1;
  else if (give > 0.5) O[7] += 1;
  else O[8] += 1;
  // The uniforms: the bake's grids whole (the map's reach eases into them), the camera's height (its place stays here, in doubles:
  // the card is handed none), the source, the light and the strength, the map's frame.
  u.cs0.x = drawing && lightUp && I[10] > 0.5 ? 1 : 0;
  u.cs0.y = I[1];
  u.cs0.w = src;
  u.cs1.x = I[7];
  u.cs1.y = I[8];
  u.cs1.z = I[9];
  u.cs1.w = CLOUD_SHADOW_TUNE.strength;
  u.cs2.x = ci * cell - I[0];
  u.cs2.y = cj * cell - I[2];
  u.cs2.z = ci - Math.floor(ci / SUN_MAP.n) * SUN_MAP.n;
  u.cs2.w = cj - Math.floor(cj / SUN_MAP.n) * SUN_MAP.n;
  u.cs3.x = cell;
  u.cs3.y = drawing ? I[5] : 0;
  u.cs3.z = drawing ? I[6] : 0;
  u.cs3.w = give;
  u.cs4.x = O[0];
  u.cs4.y = O[1];
  u.cs4.z = SUN_MAP.fade;
  u.cs4.w = SUN_MAP.reach * sc;
}

/** This frame's camera (world metres, written by the sun's frame field by field before `cloudSunHold`): [0] x, [1] y, [2] z. */
export const SUN_CAM = new Float64Array(4);

/**
 * The sun's own frame, before anything is drawn (`sun.ts`' `sync`, this frame's camera in `SUN_CAM`): a frame on which the clouds' pass
 * wrote nothing the frame before (the clouds not drawn: space, under water, switched off) stands every reader down, no cloud shadow
 * and the client's tile back. Else the uniforms, written by the clouds' pass after the last frame's scene at that frame's camera, are
 * moved onto this one (the map's centre less the camera, the bake's grids' centres, the camera's height; `SUN_IN`'s camera with them,
 * the haze's reference), so a lit fragment finds the map and the grids where they stand whatever the speed or the frame rate; a move
 * of an eighth of the map since stands the source down for the frame (the clouds' pass cuts the map after the scene). No calls.
 */
export function cloudSunHold(): void {
  const S = SUN_STATE;
  const u = SUN_U;
  // (The clouds' pass sets it to nought each frame it writes; the sun's frame finds it still 1 when the pass wrote nothing since.)
  if (S[0] > 0.5) {
    u.cs0.w = 0;
    u.cs3.w = 0;
    SUN_OUT[3] = 0;
    SUN_OUT[4] = 0;
    SUN_OUT[11] += 1;
  } else {
    const I = SUN_IN;
    const C = SUN_CAM;
    const dx = C[0] - I[0];
    const dz = C[2] - I[2];
    if (dx !== 0 || dz !== 0 || C[1] !== I[1]) {
      u.cs0.y = C[1];
      u.cs2.x -= dx;
      u.cs2.y -= dz;
      const B = SUN_TWIN_BAKE.u;
      if (B) {
        B.bk0.x -= dx;
        B.bk0.y -= dz;
        B.bk1.x -= dx;
        B.bk1.y -= dz;
      }
      I[0] = C[0];
      I[1] = C[1];
      I[2] = C[2];
      const far = (SUN_MAP.n / 8) * (S[6] > 0 ? S[6] : SUN_MAP.cell);
      if (dx >= far || -dx >= far || dz >= far || -dz >= far) {
        u.cs0.w = 0;
        SUN_OUT[3] = 0;
      }
    }
  }
  S[0] = 1;
}

/** Back to the start (a test's): nothing held, nothing marched, every reader stood down. */
export function cloudSunReset(): void {
  SUN_STATE.fill(0);
  SUN_OUT.fill(0);
  SUN_U.cs0.w = 0;
  SUN_U.cs3.w = 0;
}

// ------------------------------------------------------------------------------------------------ the pictures

/** Whether the map's picture is made (cloudSunGpu.ts' SUN_PICTURES makes it with the readers' nodes and says so here, for the report). */
export const SUN_MAP_MADE = { made: false };

// ------------------------------------------------------------------------------------------------ the call-free twin

/**
 * The twin's pictures (the proofs' read-backs, decoded to floats, four a texel in the storage's order): the bake's depths (`BAKE_N`²
 * by `BAKE_R.depth`) and the map (`SUN_MAP.n`²). Null until handed in.
 */
export const SUN_TWIN: { bake: Float32Array | null; map: Float32Array | null } = { bake: null, map: null };
/** The twin's point: [0..2] relative to `cs0` (x, y, z), [3] its world height. Its answer: [0] what gets through, [1] the depth, [2] the source read. */
/** The bake's frame the twin reads as the card does (`cloudBakeGpu.ts`' `BAKE_U`, handed in by `cloudSunGpu.ts` as it loads): null reads no bake. */
export const SUN_TWIN_BAKE: { u: { bk0: THREE.Vector4; bk1: THREE.Vector4; bk2: THREE.Vector4; bk3: THREE.Vector4 } | null } = { u: null };
export const SUN_TWIN_IN = new Float64Array(4);
export const SUN_TWIN_OUT = new Float64Array(4);
/** One filtered tap's four channels (the twin's scratch), and where it is taken: [0] u, [1] v, [2] z (picture coordinates). */
const TAP = new Float64Array(4);
const TAP_AT = new Float64Array(3);

/**
 * A filtered tap of a twin picture `a` (`w` by `w` by `d` texels of four channels, wrapped across and clamped up) at `TAP_AT`'s picture
 * coordinates, into `TAP`: the card's trilinear filter, texel middles at halves. No number crosses the call (the place is a kept
 * array's, the sizes whole); no calls but the built-in floor.
 */
function tapInto(a: Float32Array, w: number, d: number): void {
  const x = TAP_AT[0] * w - 0.5;
  const yv = TAP_AT[1] * w - 0.5;
  const zz = TAP_AT[2] * d - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(yv);
  let z0 = Math.floor(zz);
  const fx = x - x0;
  const fy = yv - y0;
  let fz = zz - z0;
  if (z0 < 0) {
    z0 = 0;
    fz = 0;
  }
  if (z0 >= d - 1) {
    z0 = d - 1;
    fz = 0;
  }
  const z1 = z0 + 1 < d ? z0 + 1 : d - 1;
  const xa = ((x0 % w) + w) % w;
  const xb = (((x0 + 1) % w) + w) % w;
  const ya = ((y0 % w) + w) % w;
  const yb = (((y0 + 1) % w) + w) % w;
  for (let c = 0; c < 4; c++) {
    const s = w * w;
    const v000 = a[(z0 * s + ya * w + xa) * 4 + c];
    const v100 = a[(z0 * s + ya * w + xb) * 4 + c];
    const v010 = a[(z0 * s + yb * w + xa) * 4 + c];
    const v110 = a[(z0 * s + yb * w + xb) * 4 + c];
    const v001 = a[(z1 * s + ya * w + xa) * 4 + c];
    const v101 = a[(z1 * s + ya * w + xb) * 4 + c];
    const v011 = a[(z1 * s + yb * w + xa) * 4 + c];
    const v111 = a[(z1 * s + yb * w + xb) * 4 + c];
    const a0 = v000 + (v100 - v000) * fx;
    const b0 = v010 + (v110 - v010) * fx;
    const a1 = v001 + (v101 - v001) * fx;
    const b1 = v011 + (v111 - v011) * fx;
    const c0 = a0 + (b0 - a0) * fy;
    const c1 = a1 + (b1 - a1) * fy;
    TAP[c] = c0 + (c1 - c0) * fz;
  }
}

/**
 * The twin of `cloudSunNode` (no arguments, no calls but the built-in floor and exp and the tap's own): the point in `SUN_TWIN_IN`, the
 * frame's numbers read off `SUN_U` and `BAKE_U` as the card reads them, the pictures `SUN_TWIN`'s; the answer into `SUN_TWIN_OUT`.
 */
export function cloudSunNum(): void {
  const u = SUN_U;
  const P = SUN_TWIN_IN;
  const O = SUN_TWIN_OUT;
  const src = u.cs0.w;
  const Lx = u.cs1.x;
  const Ly = u.cs1.y;
  const Lz = u.cs1.z;
  O[0] = 1;
  O[1] = 0;
  O[2] = 0;
  if (!(src > 0.5) || !(Ly > SUN_LIGHT_LEAST)) return;
  const ly = Ly > SUN_LIGHT_LEAST ? Ly : SUN_LIGHT_LEAST;
  let depth = 0;
  // A's share: all of it where the bake is drawn; past the map's window, where it is whole, as the map fades out (the card's `sunDepthNodes`).
  let wA = 1;
  if (src > 1.5) {
    const m = SUN_TWIN.map;
    if (!m) return;
    O[2] = 2;
    const s = (P[3] - u.cs3.y) / ly;
    const mx = (P[0] - Lx * s - u.cs2.x) / u.cs3.x;
    const mz = (P[2] - Lz * s - u.cs2.y) / u.cs3.x;
    const amx = mx + 0.5 < 0 ? -(mx + 0.5) : mx + 0.5;
    const amz = mz + 0.5 < 0 ? -(mz + 0.5) : mz + 0.5;
    const mMax = amx > amz ? amx : amz;
    let e = (SUN_MAP_WINDOW - mMax) / u.cs4.z;
    e = e < 0 ? 0 : e > 1 ? 1 : e;
    if (mMax < SUN_MAP_WINDOW) {
      TAP_AT[0] = (mx + u.cs2.z + 0.5) / SUN_MAP.n;
      TAP_AT[1] = (mz + u.cs2.w + 0.5) / SUN_MAP.n;
      TAP_AT[2] = 0.5;
      tapInto(m, SUN_MAP.n, 1);
      const sp = s > 0 ? s : 0;
      const span = TAP[2] - TAP[1] > 1 ? TAP[2] - TAP[1] : 1;
      let share = (TAP[2] - sp) / span;
      share = share < 0 ? 0 : share > 1 ? 1 : share;
      depth = TAP[0] * share * e;
    }
    wA = (1 - e) * u.cs0.x;
  }
  if (wA > 0) {
    const a = SUN_TWIN.bake;
    const B = SUN_TWIN_BAKE.u;
    if (!a || !B) {
      if (src < 1.5) return;
    } else {
      if (src < 1.5) O[2] = 1;
      const b0 = B.bk0;
      const b1 = B.bk1;
      const b2 = B.bk2;
      const b3 = B.bk3;
      const fl = b2.x;
      const up = (fl - P[3] > 0 ? fl - P[3] : 0) / ly;
      const qx = P[0] + Lx * up;
      const qz = P[2] + Lz * up;
      const yq = P[3] > fl ? P[3] : fl;
      const fx = (qx - b1.x) / b2.z;
      const fz = (qz - b1.y) / b2.z;
      const afx = fx + 0.5 < 0 ? -(fx + 0.5) : fx + 0.5;
      const afz = fz + 0.5 < 0 ? -(fz + 0.5) : fz + 0.5;
      const fMax = afx > afz ? afx : afz;
      if (fMax < SUN_BAKE_WINDOW) {
        const F = BAKE_GRIDS.far.slices;
        let wF = (yq - fl) / (b2.z * b3.w);
        wF = wF < 0 ? 0 : wF > F - 1 ? F - 1 : wF;
        TAP_AT[0] = (fx + b1.z + 0.5) / BAKE_N;
        TAP_AT[1] = (fz + b1.w + 0.5) / BAKE_N;
        TAP_AT[2] = (wF + 0.5) / BAKE_R.depth;
        tapInto(a, BAKE_N, BAKE_R.depth);
        let r = TAP[2];
        const g = TAP[3];
        const nx = (qx - b0.x) / b2.y;
        const nz = (qz - b0.y) / b2.y;
        const anx = nx + 0.5 < 0 ? -(nx + 0.5) : nx + 0.5;
        const anz = nz + 0.5 < 0 ? -(nz + 0.5) : nz + 0.5;
        const nMax = anx > anz ? anx : anz;
        if (nMax < SUN_BAKE_WINDOW) {
          const N = BAKE_GRIDS.near.slices;
          let wN = (yq - fl) / (b2.y * b3.w);
          wN = wN < 0 ? 0 : wN > N - 1 ? N - 1 : wN;
          let c = Math.floor(wN / BAKE_R.nearStride);
          if (c > BAKE_R.nearParts - 1) c = BAKE_R.nearParts - 1;
          const local = wN - c * BAKE_R.nearStride;
          TAP_AT[0] = (nx + b0.z + 0.5) / BAKE_N;
          TAP_AT[1] = (nz + b0.w + 0.5) / BAKE_N;
          TAP_AT[2] = (local + 0.5) / BAKE_R.depth;
          tapInto(a, BAKE_N, BAKE_R.depth);
          const nr = c < 0.5 ? TAP[0] : TAP[1];
          let t = (SUN_BAKE_WINDOW - nMax) / SUN_BAKE_SEAM;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          r = r + (nr - r) * t;
        }
        let e = (SUN_BAKE_WINDOW - fMax) / SUN_BAKE_SEAM;
        e = e < 0 ? 0 : e > 1 ? 1 : e;
        depth += (r + g) * e * wA;
      }
    }
  }
  O[1] = depth;
  O[0] = Math.exp(-depth * u.cs1.w);
}

/**
 * The check's numbers (`clouds({ shadowCheck })`, made on asking): `v` the check's read-back, (the truth's depth, A's, B's, 0) at each of
 * `n`² points `spacing` metres apart, each turned into what gets through (`exp(-depth · strength)`). For A and B against the truth: the
 * mean |ΔT| over every point and over the points any of the three shades (T under 0.98), and the mean ΔT (a source too light is over
 * nought); for all three, the edges' width: along every row and column, each fall or rise of at least 0.3 between two turning points
 * measured between where it passes a fifth and four fifths of its way (metres; the median and the count).
 */
export function sunCheckStats(v: Float32Array, n: number, spacing: number, strength: number): Record<string, unknown> {
  const T = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
  for (let i = 0; i < n * n; i++) for (let s = 0; s < 3; s++) T[s][i] = Math.exp(-Math.max(0, v[i * 4 + s]) * strength);
  const near = (s: number): Record<string, number> => {
    let all = 0;
    let shaded = 0;
    let shadedN = 0;
    let bias = 0;
    for (let i = 0; i < n * n; i++) {
      const d = T[s][i] - T[0][i];
      all += Math.abs(d);
      bias += d;
      if (T[0][i] < 0.98 || T[1][i] < 0.98 || T[2][i] < 0.98) {
        shaded += Math.abs(d);
        shadedN++;
      }
    }
    return { meanAbsDT: round4(all / (n * n)), meanAbsDTShaded: round4(shadedN ? shaded / shadedN : 0), meanDT: round4(bias / (n * n)), shadedShare: round4(shadedN / (n * n)) };
  };
  const edges = (s: number): Record<string, number> => {
    const widths: number[] = [];
    const t = T[s];
    const line = new Float32Array(n);
    for (let axis = 0; axis < 2; axis++) {
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) line[b] = axis === 0 ? t[a * n + b] : t[b * n + a];
        // The line's runs of one sign of slope (flat steps carry the run on), each measured between its two turning points.
        const measure = (start: number, end: number): void => {
          const lo = Math.min(line[start], line[end]);
          const hi = Math.max(line[start], line[end]);
          if (hi - lo < 0.3) return;
          const up = line[end] > line[start];
          const at = (level: number): number => {
            for (let k = start; k < end; k++) {
              const x0 = line[k];
              const x1 = line[k + 1];
              if ((up && x0 <= level && x1 >= level) || (!up && x0 >= level && x1 <= level)) return k + (x1 !== x0 ? (level - x0) / (x1 - x0) : 0);
            }
            return Number.NaN;
          };
          const w = Math.abs(at(lo + 0.8 * (hi - lo)) - at(lo + 0.2 * (hi - lo))) * spacing;
          if (Number.isFinite(w)) widths.push(w);
        };
        let start = 0;
        let dir = 0;
        for (let b = 1; b < n; b++) {
          const d = line[b] - line[b - 1];
          const sg = d > 1e-6 ? 1 : d < -1e-6 ? -1 : 0;
          if (sg !== 0 && dir !== 0 && sg !== dir) {
            measure(start, b - 1);
            start = b - 1;
          }
          if (sg !== 0) dir = sg;
        }
        measure(start, n - 1);
      }
    }
    widths.sort((x, y) => x - y);
    return { edges: widths.length, medianWidthM: widths.length ? Math.round(widths[widths.length >> 1]) : 0, meanWidthM: widths.length ? Math.round(widths.reduce((x, y) => x + y, 0) / widths.length) : 0 };
  };
  return { truth: { ...edges(0), meanT: round4(T[0].reduce((x, y) => x + y, 0) / (n * n)) }, bake: { ...near(1), ...edges(1) }, map: { ...near(2), ...edges(2) } };
}

/** The check's three pictures (what gets through, a byte a point: the truth, A, B), for the proofs' pictures. */
export function sunCheckBytes(v: Float32Array, n: number, strength: number): Uint8Array[] {
  const out = [new Uint8Array(n * n), new Uint8Array(n * n), new Uint8Array(n * n)];
  for (let i = 0; i < n * n; i++) for (let s = 0; s < 3; s++) out[s][i] = Math.round(255 * Math.exp(-Math.max(0, v[i * 4 + s]) * strength));
  return out;
}

function round4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

/** The console's word on the clouds' shadow (`__debug.clouds()`' `shadow`): a record made on asking, never in a frame. */
export function cloudSunReport(): Record<string, unknown> {
  const O = SUN_OUT;
  return {
    from: CLOUD_SHADOW_FROM[CLOUD_SHADOW_TUNE.from] ?? CLOUD_SHADOW_TUNE.from,
    strength: CLOUD_SHADOW_TUNE.strength,
    drawn: ['none', 'the bake', 'the map'][O[3]] ?? O[3],
    clientGivesWay: O[4] > 0.5,
    mapWhole: O[2] > 0.5,
    mapMade: SUN_MAP_MADE.made,
    frames: { bake: O[5], map: O[6], none: O[7], client: O[8], heldNought: O[11] },
    map: { cuts: O[9], sweeps: O[10], rowsThisFrame: O[1], cells: SUN_MAP.n, cellM: SUN_MAP.cell, steps: SUN_MAP.steps, megabytes: SUN_MAP_MADE.made ? Math.round((SUN_MAP.n * SUN_MAP.n * 8) / 1e5) / 10 : 0 },
    span: { lo: Number.isFinite(SUN_IN[5]) ? Math.round(SUN_IN[5]) : null, hi: Number.isFinite(SUN_IN[6]) ? Math.round(SUN_IN[6]) : null },
  };
}
