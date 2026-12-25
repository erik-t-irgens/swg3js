// Row 24a's item 8 (the brief `A:\swg3js\port\pass3-design\shape-rebuild\light-bake.md`) and its close (`light-bake-close.md`): the
// clouds' shadow is the light bake's, the cloud's transmittance toward the light at a point, read the same by a lit fragment and by a
// compute (`cloudSunNode`), with a call-free twin (`cloudSunNum`):
//
//   - **the bake's grids**: the light bake's light picture (`cloudBakeGpu.ts`' `BAKE_PICTURES.light`): what the cloud toward the light
//     lets through from 180 m to the grids' top, at the point's own height. Where the point stands inside the near grid, the near grid's
//     own part (125 m cells over the central 32 km, a tenth of the light's reach to the reach) times the far grid's past the reach (500 m
//     cells over 128 km); past it, the far grid's for the whole line, eased one into the other over the near grid's last cells. A point
//     under the grids' floor (the lowest band's bottom, on the far lattice) follows the light up to it. Free where the bake runs; reaches
//     64 km; two filtered taps. The first 180 m along the light is not counted: under the floor no cloud stands there, and a receiver
//     inside a cloud misses its own first 180 m.
//   - **soft edges, never squares**: each cell's depth is made light in the bake, the strength in it, and blended with its neighbours'
//     there (`BAKE_SOFT`); the readers blend that light and nothing else. Until 22 December the readers blended the depth and took e to the
//     minus it after, so beside a deep cell the shadow was black almost at once and its edge ran along the cells, blocks 500 m a side
//     (under a light below 40 degrees or so nearly all of a shadow is the far grid's, at the player's feet too). An edge is some
//     500 to 700 m wide now where the far cells make it: far softer than a true one, which the half-degree sun blurs by 20 m at noon,
//     2 km under a cloud, and some 200 m across the light at 5 degrees; a cell can hold no finer.
//   - **the client's grey tile** wherever the bake has nothing: the light bake switched off, its grids not yet whole (its first two
//     sweeps after an arrival, a teleport, a stack edited, the light handed to the moon), and past its far grid (64 km at the clouds'
//     scale 1, faded over its last eight cells); the ground's and the rings' own tile as before row 24a.
//
// Where the bake is drawn the client's tile gives way (`cloudSunGiveAtViewNode`: the ground and the rings read it at each fragment
// beside their tile's own switch, the bake's share there), so the two never darken one place and past the bake's reach the tile comes
// back; with the grids whole and the light too low to cast (`SUN_LIGHT_LEAST`) it gives way everywhere and nothing darkens. The design's
// own map (row 24a's source B) stood beside it for the prototype and went when the comparison was decided (7 December: "the bake is
// definitely superior"), with "Cloud shadow from".
//
// This half is pure (the dials, the frame, the twin, the check's numbers: the WebGL boot loads it through the dials); the card's half,
// the readers' nodes, is `cloudSunGpu.ts`. Every lit program binds the bake's light picture for good (made once a session and never
// made again) and reads whether it is drawn from the uniforms below alone, in the sun light's colour node
// (`src/core/gpu/cloudSunLight.ts`): a picture swapped under one binding reached only the render objects three refreshed in full after
// the swap, never a still or bundled one (`webgpu.md`). The haze volume's compute reads it on its single-scattered sunlight alone
// (`airTables.ts`), so air under a gap glows. Pass 4 moves the colour node's call into its one sun-visibility function (the darkest of
// the solid terms times this) and the cloud leaves the node in that change.
//
// The uniforms are camera-relative and the clouds' pass writes them after the scene is drawn, so the sun's own frame, before anything
// is drawn, moves them onto this frame's camera (`cloudSunHold`, the camera in `SUN_CAM`): a lit fragment reads the grids where they
// are, whatever the speed or the frame rate (a move past the grids' window reads nothing there, and the tile comes back).
//
// Every number lives in kept arrays and vectors (no number is handed to a frame's call, nothing is made); the uniforms start as
// fractions (`webgpu.md`).

import * as THREE from 'three';
import { BAKE_GRIDS, BAKE_L, BAKE_N } from './cloudBake.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4 } from './cloudLayers.ts';


// ------------------------------------------------------------------------------------------------ the dials

/**
 * The clouds' shadow's dial (the debug menu's and the lab's "Cloud shadows", the console's `clouds({ tune: { shadow } })`).
 */
export const CLOUD_SHADOW_TUNE = {
  /**
   * How dark the clouds' shadow is on the ground and everything lit: the cloud's depth toward the light times this before it is taken
   * as what gets through. 1 to start, the clouds' own depth, whole at every sun (the clouds take the part of it past the light march's
   * reach by the light's height, `farLightInto`); more is darker, 0 none. It goes into each cell as the light bake works it, so a move of
   * it comes over the ground with the bake's next sweep (`bakePeriod`, 2 seconds).
   */
  strength: 1,
};

/** The dial's range (the menu's slider and the console's clamp). */
export const CLOUD_SHADOW_RANGE: Readonly<Record<keyof typeof CLOUD_SHADOW_TUNE, readonly [number, number]>> = {
  strength: [0, 3],
};

/** What the console hears for `from`, the prototype's "Cloud shadow from", gone with the design's map. */
export const SHADOW_FROM_GONE = "from is gone: the light bake draws the clouds' shadow wherever its grids are whole, the client's grey tile elsewhere";

/** Set the clouds' shadow's dial from the console: answers what was refused, in words. */
export function tuneShadow(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (k === 'from') {
      said.push(SHADOW_FROM_GONE);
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

// ------------------------------------------------------------------------------------------------ the bake's window

/** The bake's grids' window (`cloudMarch.ts`' `BAKE_WINDOW`), and the cells the near grid eases into the far over, and the far grid fades out over. */
export const SUN_BAKE_WINDOW = BAKE_N / 2 - 1.5;
export const SUN_BAKE_SEAM = 8;
/** A light this little over the horizon casts no cloud shadow (its line through the stack is longer than any grid holds). */
export const SUN_LIGHT_LEAST = 0.02;
/** The least as the card holds it (a float: 0.019999999552965164), what the frame's test compares a light rounded to a float with. */
export const SUN_LIGHT_LEAST_F = Math.fround(SUN_LIGHT_LEAST);
/** The check's truth's longest line (metres at the clouds' scale 1: a low sun's line through the stack is cut there; the far grid reaches as far). */
export const SUN_CHECK_REACH = 64_000;

// ------------------------------------------------------------------------------------------------ the frame's numbers

/**
 * The uniforms every reader takes (single vectors of the render group, written in place, begun as fractions):
 *   cs0 (the bake's shadow drawn, 0 or 1; the camera's height, world metres; the client's tile gives way, 0 or 1; unused, never written): every
 *       reader's point is the camera's offset to it (the anchor rule: no place from the world's middle is handed to the card), the
 *       camera's place kept in SUN_IN in doubles;
 *   cs1 (the light's way, unit; the strength, which the light bake's compute alone reads and the clouds' pass writes before the bake:
 *       `bakeStep`).
 */
export const SUN_U = {
  cs0: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  cs1: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
};

/**
 * The frame's numbers, written by the caller field by field: [0] the camera's x, [1] its y, [2] its z (world metres), [4] a layer of the
 * stack drawn this frame (1) or none (0, `sunSpanFrame`), [6..8] the clouds' light way (unit), [9] the bake's grids whole and drawn this
 * frame (1), [10] the clouds drawing this frame (1). [3], [5] and [11] are written by no frame since the clouds' consolidation, C2.5
 * (the clouds' scale, the stack's top and the map's base spread, which only the check and the report read, now worked when they are
 * asked: `sunSpanOf`).
 */
export const SUN_IN = new Float64Array(12);
/** The state: [0] 1 from the sun's own frame (`cloudSunHold`) until the clouds' pass writes (nought). */
export const SUN_STATE = new Float64Array(1);
/**
 * The frame's word and the counts since the start: [0] the bake's shadow drawn this frame (1), [1] the client's tile gives way (1),
 * [2] frames the bake's shadow was drawn, [3] frames its grids were whole under a light too low to cast, [4] frames with the clouds
 * drawn and no layer (a clear sky: nothing cast, the tile gives way), [5] frames the client's tile showed with the clouds drawn (the
 * bake switched off or its grids not yet whole), [6] frames held to nought because the clouds did not write.
 */
export const SUN_OUT = new Float64Array(8);

/**
 * The frame's word on the stack into `SUN_IN[4]`: 1 where a layer of it is drawn, 0 with none (no stack, or every layer's count nought).
 * Reads the stack as packed (`CLOUD_FEED`), as the bake's floor does (`bakeFloorFrame`). Nothing made, nothing handed but the stack.
 * (The clouds' consolidation, C2.5: the span it worked a frame before, its lowest band's bottom less the map's base spread and its top,
 * reached no card since row 24a's close; the check and the report work it when asked, `sunSpanOf`. Its name stays though it works no
 * span: `cloudDyn.test.ts` loads 85b8ff2's march out of git against this module, which imports it by that name.)
 */
export function sunSpanFrame(stack: Float32Array | Float64Array | null, count: number): void {
  const I = SUN_IN;
  I[4] = 0;
  if (!stack) return;
  const V = CLOUD_LAYER_VEC4 * 4;
  for (let i = 0; i < count && i < CLOUD_LAYER_MAX; i++) {
    if (stack[i * V + 7] > 0.5) {
      I[4] = 1;
      return;
    }
  }
}

/**
 * On asking (the check, the report; never in a frame): the stack's span into `out`, [0] the lowest drawn band's bottom (a layer's base
 * less the map's base spread `spread`) and [1] the highest drawn layer's top (world metres), both NaN with none drawn.
 */
export function sunSpanOf(stack: Float32Array | Float64Array | null, count: number, spread: number, out: Float64Array): void {
  out[0] = Number.NaN;
  out[1] = Number.NaN;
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
  out[0] = lo;
  out[1] = hi;
}

/**
 * One frame of the clouds' shadow (no arguments, no calls): reads `SUN_IN` and writes `SUN_U` (all but the strength) and `SUN_OUT`.
 * The bake's shadow is drawn where its grids are whole under a stack of layers drawn and a light high enough to cast; the client's tile
 * gives way there, and under a clear sky (the clouds drawn with no layer: nothing to cast), and nowhere else (the bake switched off, its
 * grids not yet whole), so the tile shows wherever the bake has nothing. Called by the clouds' pass each frame it draws, after the bake's
 * own frame; `cloudSunHold` stands every reader down on a frame it did not.
 */
export function cloudSunFrame(): void {
  const I = SUN_IN;
  const O = SUN_OUT;
  const u = SUN_U;
  const passOn = I[10] > 0.5;
  const layers = I[4] > 0.5;
  const whole = passOn && layers && I[9] > 0.5;
  // (In single precision, as the card compared it before the clouds' consolidation's C2.5 took its test out: `cs1.y` reaches it rounded
  // to a float and its least is a float literal, so a light a hair over the least in doubles that rounds to it cast no shadow there; the
  // wave's check found that window, 4.8e-10 wide. `cs0.x` alone decides on the card now, so it says what the card's test said.)
  const lightUp = Math.fround(I[7]) > SUN_LIGHT_LEAST_F;
  SUN_STATE[0] = 0;
  const drawn = whole && lightUp ? 1 : 0;
  const give = passOn && (whole || !layers) ? 1 : 0;
  O[0] = drawn;
  O[1] = give;
  if (drawn > 0.5) O[2] += 1;
  else if (whole) O[3] += 1;
  else if (give > 0.5) O[4] += 1;
  else if (passOn) O[5] += 1;
  // The uniforms: the bake's shadow drawn, the camera's height (its place stays here, in doubles: the card is handed none), the tile's
  // give-way and the light.
  u.cs0.x = drawn;
  u.cs0.y = I[1];
  u.cs0.z = give;
  u.cs1.x = I[6];
  u.cs1.y = I[7];
  u.cs1.z = I[8];
}

/** This frame's camera (world metres, written by the sun's frame field by field before `cloudSunHold`): [0] x, [1] y, [2] z. */
export const SUN_CAM = new Float64Array(4);

/**
 * The sun's own frame, before anything is drawn (`sun.ts`' `sync`, this frame's camera in `SUN_CAM`): a frame on which the clouds' pass
 * wrote nothing the frame before (the clouds not drawn: space, switched off, SWG's Sky row) stands every reader down, no cloud shadow
 * and the client's tile back. Else the uniforms, written by the clouds' pass after the last frame's scene at that frame's camera, are
 * moved onto this one (the bake's grids' centres, the camera's height; `SUN_IN`'s camera with them, the haze's reference), so a lit
 * fragment finds the grids where they stand whatever the speed or the frame rate (a move past their window finds nothing there, and the
 * tile comes back with the give-way's own fade). The camera's step alone: the wind the grids ride moves them on when the pass next writes,
 * a frame's wind later (some 0.1 m). No calls.
 */
export function cloudSunHold(): void {
  const S = SUN_STATE;
  const u = SUN_U;
  // (The clouds' pass sets it to nought each frame it writes; the sun's frame finds it still 1 when the pass wrote nothing since.)
  if (S[0] > 0.5) {
    u.cs0.x = 0;
    u.cs0.z = 0;
    SUN_OUT[0] = 0;
    SUN_OUT[1] = 0;
    SUN_OUT[6] += 1;
  } else {
    const I = SUN_IN;
    const C = SUN_CAM;
    const dx = C[0] - I[0];
    const dz = C[2] - I[2];
    if (dx !== 0 || dz !== 0 || C[1] !== I[1]) {
      u.cs0.y = C[1];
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
    }
  }
  S[0] = 1;
}

/**
 * The picture has changed over to one with no clouds' pass (the Effects switch, `App.reconcileEffects`): what the old one wrote is not
 * this picture's, so the next frame's `cloudSunHold` stands every reader down, in its first frame and not in its second.
 */
export function cloudSunDown(): void {
  SUN_STATE[0] = 1;
}

/** Back to the start (a test's): nothing held, every reader stood down. */
export function cloudSunReset(): void {
  SUN_STATE.fill(0);
  SUN_OUT.fill(0);
  SUN_U.cs0.x = 0;
  SUN_U.cs0.z = 0;
}

// ------------------------------------------------------------------------------------------------ the call-free twin

/**
 * The twin's picture (the proofs' read-back, decoded to floats, four a texel in the storage's order): the bake's light (`BAKE_N`² by
 * `BAKE_L.depth`). Null until handed in.
 */
export const SUN_TWIN: { bake: Float32Array | null } = { bake: null };
/** The bake's frame the twin reads as the card does (`cloudBakeGpu.ts`' `BAKE_U`, handed in by `cloudSunGpu.ts` as it loads): null reads no bake. */
export const SUN_TWIN_BAKE: { u: { bk0: THREE.Vector4; bk1: THREE.Vector4; bk2: THREE.Vector4; bk3: THREE.Vector4 } | null } = { u: null };
/** The twin's point: [0..2] relative to the camera (x, y, z), [3] its world height. Its answer: [0] what gets through, [1] the bake read (1). */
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
 * The twin of `cloudSunNode` (no arguments, no calls but the built-in floor and the tap's own): the point in `SUN_TWIN_IN`, the
 * frame's numbers read off `SUN_U` and `BAKE_U` as the card reads them, the picture `SUN_TWIN`'s; the answer into `SUN_TWIN_OUT`.
 */
export function cloudSunNum(): void {
  const u = SUN_U;
  const P = SUN_TWIN_IN;
  const O = SUN_TWIN_OUT;
  const Lx = u.cs1.x;
  const Ly = u.cs1.y;
  const Lz = u.cs1.z;
  O[0] = 1;
  O[1] = 0;
  // (The clouds' consolidation, C2.5: `cs0.x` alone, as the card's function reads it; the clamp below is its `max(L.y, SUN_LIGHT_LEAST)`.)
  if (!(u.cs0.x > 0.5)) return;
  const a = SUN_TWIN.bake;
  const B = SUN_TWIN_BAKE.u;
  if (!a || !B) return;
  O[1] = 1;
  const ly = Ly > SUN_LIGHT_LEAST ? Ly : SUN_LIGHT_LEAST;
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
    TAP_AT[2] = (wF + 0.5) / BAKE_L.depth;
    tapInto(a, BAKE_N, BAKE_L.depth);
    let l = TAP[2];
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
      let c = Math.floor(wN / BAKE_L.nearStride);
      if (c > BAKE_L.nearParts - 1) c = BAKE_L.nearParts - 1;
      const local = wN - c * BAKE_L.nearStride;
      TAP_AT[0] = (nx + b0.z + 0.5) / BAKE_N;
      TAP_AT[1] = (nz + b0.w + 0.5) / BAKE_N;
      TAP_AT[2] = (local + 0.5) / BAKE_L.depth;
      tapInto(a, BAKE_N, BAKE_L.depth);
      const near = (c < 0.5 ? TAP[0] : TAP[1]) * g;
      let t = (SUN_BAKE_WINDOW - nMax) / SUN_BAKE_SEAM;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      l = l + (near - l) * t;
    }
    let e = (SUN_BAKE_WINDOW - fMax) / SUN_BAKE_SEAM;
    e = e < 0 ? 0 : e > 1 ? 1 : e;
    O[0] = 1 + (l - 1) * e;
  }
}

/**
 * What gets through at one point of the check's read-back `v`, (the truth's depth, what the bake lets through, 0, 0) a point: the truth's
 * (`s` 0) as `exp(-depth · strength)`, the bake's (1) as it was read, the strength in it since it was baked.
 */
function checkThrough(v: Float32Array, i: number, s: number, strength: number): number {
  return s === 0 ? Math.exp(-Math.max(0, v[i * 4]) * strength) : v[i * 4 + 1];
}

/**
 * The check's numbers (`clouds({ shadowCheck })`, made on asking) from its read-back at each of `n`² points `spacing` metres apart
 * (`checkThrough`), at the dial's strength. For the bake against the truth: the mean |ΔT| over every point and over the points either
 * shades (T under 0.98), and the mean ΔT (a shadow too light is over nought); for both, the edges' width: along every row and column,
 * each fall or rise of at least 0.3 between two turning points measured between where it passes a fifth and four fifths of its way
 * (metres; the median and the count).
 */
export function sunCheckStats(v: Float32Array, n: number, spacing: number, strength: number): Record<string, unknown> {
  const T = [new Float32Array(n * n), new Float32Array(n * n)];
  for (let i = 0; i < n * n; i++) for (let s = 0; s < 2; s++) T[s][i] = checkThrough(v, i, s, strength);
  const near = (s: number): Record<string, number> => {
    let all = 0;
    let shaded = 0;
    let shadedN = 0;
    let bias = 0;
    for (let i = 0; i < n * n; i++) {
      const d = T[s][i] - T[0][i];
      all += Math.abs(d);
      bias += d;
      if (T[0][i] < 0.98 || T[1][i] < 0.98) {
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
  return { truth: { ...edges(0), meanT: round4(T[0].reduce((x, y) => x + y, 0) / (n * n)) }, bake: { ...near(1), ...edges(1) } };
}

/** The check's two pictures (what gets through, a byte a point: the truth, the bake), for the proofs' pictures. */
export function sunCheckBytes(v: Float32Array, n: number, strength: number): Uint8Array[] {
  const out = [new Uint8Array(n * n), new Uint8Array(n * n)];
  for (let i = 0; i < n * n; i++) for (let s = 0; s < 2; s++) out[s][i] = Math.round(255 * checkThrough(v, i, s, strength));
  return out;
}

function round4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

/**
 * The console's word on the clouds' shadow (`__debug.clouds()`' `shadow`): a record made on asking, never in a frame. The span is the
 * stack's handed in (the run's packed stack, its count and the map's base spread), worked here (`sunSpanOf`).
 */
export function cloudSunReport(stack: Float32Array | null = null, count = 0, spread = 0): Record<string, unknown> {
  const O = SUN_OUT;
  const s = new Float64Array(2);
  sunSpanOf(stack, count, spread, s);
  return {
    strength: CLOUD_SHADOW_TUNE.strength,
    drawn: O[0] > 0.5 ? 'the bake' : 'none',
    clientGivesWay: O[1] > 0.5,
    frames: { bake: O[2], lowLight: O[3], clear: O[4], client: O[5], heldNought: O[6] },
    span: { lo: Number.isFinite(s[0]) ? Math.round(s[0]) : null, hi: Number.isFinite(s[1]) ? Math.round(s[1]) : null },
  };
}
