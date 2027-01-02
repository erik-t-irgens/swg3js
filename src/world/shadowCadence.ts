// The sun's shadow cascades drawn by age (the performance pass's sixth wave): the near cascade every frame, the middle
// and far ones only when their maps would otherwise be shown older than their ages, each held exactly where its map was
// drawn for as long as it covers what the camera sees.
//
// Three skips a light whose `shadow.autoUpdate` and `shadow.needsUpdate` are both false, walk and all, and leaves its map
// as it was (`WebGLShadowMap`'s light loop); that is the whole of the mechanism. Its one trap is that three's cascades
// move every light every frame (`CSM.update`) and `refreshCascadeBoxes` works every light's matrix out again from where
// it was moved to, so an old map read through this frame's matrix is wrong (45% of a picture's pixels, research 5). So a
// cascade not drawn this frame has its light and its target put back where its map was drawn from **between
// `csm.update()` and `refreshCascadeBoxes`**, and every reader (the receivers, the ambient occlusion's cascades, the
// grass's matrices by reference, the leaf cards' push toward the light, the bodies' cascade test) sees one cascade whose
// matrix is the one its map was drawn with.
//
// What a hold promises is decided by guards over three's own fitting (`holdCovers`): across the light, every corner of the
// band the shader samples the cascade over (CSMShader.js's `csmx` to `csmy`) that the fresh box holds, the held box holds
// with `coverMargin` to spare (or as much as the fresh box gives it); along the sun the held map's deep end is never more
// than `coverDeep` short of the fresh map's (or of the band's deepest corner, where that is nearer), and the held light
// never more than `coverHigh` nearer the slice. A sun that has moved past `sunStepDeg`, a mover whose shade the held map
// would show in the wrong place (`moverMeets`), a map that is null or a cascade made dirty by the world's own events
// (`dirtyAll`) all draw the cascade now; and the stagger keeps two far cascades due by age alone from being drawn on one
// frame.
//
// `autoUpdate` of each light is written by `ShadowHold.decide` and `dirtyAll` and nowhere else: true for a cascade due,
// false for one held, so a draw that no `decide` preceded (the settle's frame, a respawn, `bench`, the picture helpers)
// draws what the last frame left due at the pose it left and skips only what was held then.
//
// Every number of ours is in `SHADOW_PASS_TUNE`, live through `__debug.shadowPass({ tune })`. Pure but for three's
// vectors and matrices; node loads it (`shadowCadence.test.ts`, `shadowHold.test.ts`). Nothing in a frame allocates: the
// per-frame paths read and write kept records, and the positional forms are for the tests and the console.
import * as THREE from 'three';
import { FIXED_DT } from '../core/physics.ts';

/** The cascades this holds at most: three, the game's, and one spare so a fourth never overruns a kept array. */
export const CASCADES_MOST = 4;

/** Why a cascade was drawn this frame, or `held` when it was not. */
export type ShadowReason = 'first' | 'dirty' | 'age' | 'cover' | 'deep' | 'high' | 'sun' | 'mover' | 'held';
export const SHADOW_REASONS: readonly ShadowReason[] = ['first', 'dirty', 'age', 'cover', 'deep', 'high', 'sun', 'mover', 'held'];
const REASON_INDEX: Record<ShadowReason, number> = { first: 0, dirty: 1, age: 2, cover: 3, deep: 4, high: 5, sun: 6, mover: 7, held: 8 };

/**
 * The cascades' numbers. `maxAgeMs`, `fastMover` and `coverDeep` change what the owner sees (how far a moving thing's
 * shadow may trail it in the far maps, and how far the far map's own cut-off may step while the view turns): his eye,
 * on the debug menu's sliders. The rest is technical. `cadence` false draws every cascade every frame, today's; so does
 * `maxAgeMs` [0, 0, 0].
 */
export const SHADOW_PASS_TUNE = {
  /** The far cascades drawn by age, each held where its map was drawn; false draws every cascade every frame (today). The perf switch `shadowCadence`. */
  cadence: true,
  /**
   * A cascade is drawn on any frame where its map would otherwise be shown this old or older, in ms: the near map
   * every frame; the middle and the far (where each ends is `shadowSplits.ts`') at 144 Hz every 2nd and every 12th frame. It
   * is how far a moving thing's shadow may trail it there: a walker at 6 m/s 8 and 50 cm, about a texel of either map on
   * High (10 and 47 cm) and nearly two of the far map's on Ultra (29). Counted in time, so the trail is the same at every frame
   * rate, and on every world, whether or not its land shades it. [0, 0, 0] is every map every frame.
   * What stands still there is shaded by the land's own long shadows as well (`landShadow/`), which no map's age moves.
   * The owner's eye.
   * But for `stagger`: when the middle and far come due on one frame the older map is drawn and the other is shown one
   * frame more, past this age by up to a frame (by a slow frame's length after a hitch).
   */
  maxAgeMs: [0, 13, 83] as number[],
  /** Never two far cascades due by age alone on one frame: the older map first, the other a frame later. Technical: a far draw never stacks into a spike. */
  stagger: true,
  /** Metres across the light every corner of the band the shader samples a held cascade over must stay inside its box (or as much as the fresh box gives that corner). Technical. */
  coverMargin: 2,
  /**
   * Metres: how far a held map's deep end may fall short of where this frame's fresh map's would end (or of the band's
   * deepest corner where that is nearer). 0, exact: since the owner's answer to Q8 every shadow map's depth reaches its
   * whole band (`farDepth` 'whole', `shadowCameraFar`), so a held far map loses no ground of it and this seldom refuses.
   * With the far map's old depth (`farDepth` 'slice', which ended inside its own band looking across the sun) a number
   * above nought lets that cut-off step by up to this while the view turns, where 0 draws the far map on about half the
   * frames turning. The owner's eye.
   */
  coverDeep: 0,
  /** Metres: how much nearer the slice than the fresh fit a held light may stand (it keeps LIGHT_MARGIN less this over the slice's most sunward corner). Technical. */
  coverHigh: 30,
  /** Degrees: a held cascade whose light points further than this from the sun now is drawn now (a time jump, an arrival under another sun). Technical. */
  sunStepDeg: 0.25,
  /**
   * m/s: how fast a vehicle, a starport's shuttle in flight or another player's ride or figure must go for the shade it
   * casts to be kept up with: each map is then drawn whenever it has moved, wherever that shade falls in what the camera
   * sees through the map. At 40 m/s a speeder's shadow would trail 1.6 m in the far map; 0 is every one of them at any
   * speed. The owner's eye. The shade a hull casts on itself has no number here: that one follows from the map's own
   * texel (`moverMeets`).
   */
  fastMover: 20,
  /** A region tier's still placed casters reach the shadow maps as one draw (`shadowBatches.ts`); false stops drawing the batches built. The perf switch `shadowBatches`. */
  batches: true,
  /** Milliseconds of one frame a tier's batch may be filled for; its pieces cast as they always did until it is whole. Technical. */
  buildSliceMs: 4,
};
export type ShadowPassTune = typeof SHADOW_PASS_TUNE;

/** Each number's range: a value past it is held at its edge and said. */
const RANGES: Record<string, [number, number]> = {
  coverMargin: [0, 100],
  coverDeep: [0, 1000],
  coverHigh: [0, 150],
  sunStepDeg: [0, 90],
  fastMover: [0, 2000],
  buildSliceMs: [0.25, 100],
};
const AGE_MOST = 1000;
const FLAGS = ['cadence', 'stagger', 'batches'] as const;

/**
 * Move the table in memory (never saved), as `__debug.shadowPass({ tune })` and the debug menu's sliders do: a number is
 * clamped to its range, a flag must be a boolean, `maxAgeMs` is an array or an object of indices (`{ 1: 33 }`, which is
 * what the menu's line writes) each clamped 0 to 1000; anything else is refused. Answers words for whatever was held or
 * refused.
 */
export function tuneShadowPass(patch: Record<string, unknown>): string[] {
  const t = SHADOW_PASS_TUNE as unknown as Record<string, unknown>;
  const words: string[] = [];
  for (const k of Object.keys(patch)) {
    const v = patch[k];
    if (k === 'maxAgeMs') {
      if (!v || typeof v !== 'object') {
        words.push('maxAgeMs is an array of milliseconds a cascade, or an object of them by index');
        continue;
      }
      const ages = SHADOW_PASS_TUNE.maxAgeMs;
      for (const key of Object.keys(v as object)) {
        const i = Number(key);
        const n = (v as Record<string, unknown>)[key];
        if (!Number.isInteger(i) || i < 0 || i >= CASCADES_MOST) {
          words.push(`maxAgeMs has no cascade ${key}`);
          continue;
        }
        if (typeof n !== 'number' || !Number.isFinite(n)) {
          words.push(`maxAgeMs[${i}] must be a number of milliseconds`);
          continue;
        }
        const held = Math.min(AGE_MOST, Math.max(0, n));
        if (held !== n) words.push(`maxAgeMs[${i}] held at ${held} (0 to ${AGE_MOST})`);
        while (ages.length <= i) ages.push(0);
        ages[i] = held;
      }
      continue;
    }
    if ((FLAGS as readonly string[]).includes(k)) {
      if (typeof v !== 'boolean') words.push(`${k} is true or false`);
      else t[k] = v;
      continue;
    }
    const range = RANGES[k];
    if (!range) {
      words.push(`the shadow pass has no number named ${k}`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      words.push(`${k} must be a number`);
      continue;
    }
    const held = Math.min(range[1], Math.max(range[0], v));
    if (held !== v) words.push(`${k} held at ${held} (${range[0]} to ${range[1]})`);
    t[k] = held;
  }
  return words;
}

/**
 * How deep each shadow map reaches, the owner's answer to Q8 ('whole', since 2026-10-19) or the old depth ('slice', the
 * perf switch `farDepth`'s first value, kept to compare). The shadow camera stands `margin` toward the sun beyond its
 * slice's most sunward corner; 'slice' gave every cascade `margin + distance` (470 m), which leaves the far slice's ground
 * past the map's deep end whenever the view is across the sun (the slice runs up to about 750 m along it); 'whole' gives
 * each the larger of that distance and its own box's width, which is its slice's diameter and so reaches every receiver
 * of the slice (only the far cascade's moves, to about 966 m at the game's camera). The one formula the world's
 * `applyShadowQuality` and the tests both use.
 */
export type FarDepth = 'slice' | 'whole';
export function shadowCameraFar(farDepth: FarDepth, margin: number, distance: number, boxWidth: number): number {
  return margin + (farDepth === 'whole' ? Math.max(distance, boxWidth) : distance);
}

// ---------------------------------------------------------------------------------------------------------------------
// The view the guards read, and the band a cascade is sampled over.

/** Indices into `ShadowView.num`. */
const TANX = 0;
const TANY = 1;
const NEAR = 2;
const FAR = 3;
const HALF_TEXEL = 4;
const SOFT = 5;
const LIT = 6;

/**
 * The view as the guards read it, written once a frame from the camera `csm.update` just fitted to: where it stands, the
 * projection's own half-extents at one metre (so aiming's zoom is counted), the near plane and the shadow distance
 * (`min(camera.far, maxFar)`, the shader's `shadowFar`), the way toward the sun, and what the movers are asked with about
 * one cascade: its band, half a texel of its map, its blur, and how high toward the sun it draws anything at all. Kept;
 * nothing is made.
 */
export class ShadowView {
  readonly at = new THREE.Vector3();
  readonly sun = new THREE.Vector3(0, 1, 0);
  /** tanX, tanY, near, shadow distance; then of the cascade being asked about, half its map's texel and its blur's width in metres, and the place along the sun past which its light draws nothing. */
  readonly num = new Float64Array(7);
  /** The band of the cascade being asked about: its near and far distance along the view. */
  readonly band = new Float64Array(2);
}

/**
 * The band of view distances the shader samples cascade `i` over (`CSMShader.js`: `csmx = x - margin / 2`, `csmy = y +
 * margin / 2`, the margin `0.25 · edge²`, the edges `CSM_cascades[i]`, shares of `shadowFar - cameraNear`), the last
 * cascade's far end its slice's (as its box is: the outer fade band past it is not guarded, the design's guards say why),
 * the first cascade's near end the near plane. Into `out[0]` and `out[1]`.
 */
export function cascadeBand(breaks: readonly number[], maxFar: number, near: number, i: number, out: { [k: number]: number }): void {
  const span = maxFar - near;
  const x = i > 0 ? breaks[i - 1] : 0;
  const y = breaks[i];
  let n = (x - (0.25 * x * x) / 2) * span;
  if (!(n > near)) n = near;
  const f = i === breaks.length - 1 ? y * span : (y + (0.25 * y * y) / 2) * span;
  out[0] = n;
  out[1] = f;
}

/** `cascadeBand` read off the view's own near and shadow distance, into its band: the per-frame form. */
function bandInto(breaks: readonly number[], v: ShadowView, i: number): void {
  const num = v.num;
  const near = num[NEAR];
  const span = num[FAR] - near;
  const x = i > 0 ? breaks[i - 1] : 0;
  const y = breaks[i];
  let n = (x - (0.25 * x * x) / 2) * span;
  if (!(n > near)) n = near;
  v.band[0] = n;
  v.band[1] = i === breaks.length - 1 ? y * span : (y + (0.25 * y * y) / 2) * span;
}

/**
 * The band's eight corners in the world: at each of its two distances along the view, the four corners of the view's
 * own frustum there (`tanX` and `tanY` its half-extents at one metre), carried by the camera's world matrix. Into kept
 * vectors. (The design gave this the field of view and the aspect; the projection's own half-extents are taken instead,
 * so a view zoomed to aim is the band it really is.)
 */
export function bandCorners(cameraWorld: THREE.Matrix4, tanX: number, tanY: number, near: number, far: number, out: THREE.Vector3[]): void {
  let k = 0;
  for (let e = 0; e < 2; e++) {
    const d = e === 0 ? near : far;
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sy = -1; sy <= 1; sy += 2) out[k++].set(sx * tanX * d, sy * tanY * d, -d).applyMatrix4(cameraWorld);
    }
  }
}

function bandCornersInto(cameraWorld: THREE.Matrix4, v: ShadowView, out: THREE.Vector3[]): void {
  const tx = v.num[TANX];
  const ty = v.num[TANY];
  let k = 0;
  for (let e = 0; e < 2; e++) {
    const d = v.band[e];
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sy = -1; sy <= 1; sy += 2) out[k++].set(sx * tx * d, sy * ty * d, -d).applyMatrix4(cameraWorld);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The guards.

/** What `holdCovers` reads: the band's corners, each light's frame inverted, the way to the sun, and four numbers. Kept. */
export class CoverQuery {
  readonly corners: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  readonly heldInv = new THREE.Matrix4();
  readonly freshInv = new THREE.Matrix4();
  readonly sun = new THREE.Vector3(0, 1, 0);
  /** The box's half width, the held light's place along the sun, the fresh light's, and the shadow camera's range. */
  readonly num = new Float64Array(4);
}

/**
 * Whether a held cascade still covers this frame's band, by its own reason or '': **the deep side**, the held map's deep
 * end (its light's place along the sun less the range) no more than `coverDeep` short of the fresh map's, or of the
 * band's deepest corner along the sun where that is nearer (one-sided: a held light nearer the slice only deepens its
 * map), else `deep`; **the near side**, the held light no more than `coverHigh` nearer the slice than the fresh fit, else
 * `high`; **across the light**, every corner inside the held box with `coverMargin` to spare, or as much as the fresh box
 * gives that corner where that is less, else `cover`. A fresh fit always passes.
 */
export function holdCoversIn(q: CoverQuery, tune: ShadowPassTune = SHADOW_PASS_TUNE): ShadowReason | '' {
  const half = q.num[0];
  const heldDepth = q.num[1];
  const freshDepth = q.num[2];
  const far = q.num[3];
  const s = q.sun;
  const cs = q.corners;
  let bandMin = Number.POSITIVE_INFINITY;
  for (let k = 0; k < 8; k++) {
    const c = cs[k];
    const along = c.x * s.x + c.y * s.y + c.z * s.z;
    if (along < bandMin) bandMin = along;
  }
  const freshDeep = freshDepth - far;
  const needDeep = freshDeep > bandMin ? freshDeep : bandMin;
  if (heldDepth - far - needDeep > tune.coverDeep) return 'deep';
  if (freshDepth - heldDepth > tune.coverHigh) return 'high';
  const h = q.heldInv.elements;
  const f = q.freshInv.elements;
  const margin = tune.coverMargin;
  for (let k = 0; k < 8; k++) {
    const c = cs[k];
    const hx = h[0] * c.x + h[4] * c.y + h[8] * c.z + h[12];
    const hy = h[1] * c.x + h[5] * c.y + h[9] * c.z + h[13];
    const fx = f[0] * c.x + f[4] * c.y + f[8] * c.z + f[12];
    const fy = f[1] * c.x + f[5] * c.y + f[9] * c.z + f[13];
    const held = half - (Math.abs(hx) > Math.abs(hy) ? Math.abs(hx) : Math.abs(hy));
    const fresh = half - (Math.abs(fx) > Math.abs(fy) ? Math.abs(fx) : Math.abs(fy));
    if (held < (margin < fresh ? margin : fresh)) return 'cover';
  }
  return '';
}

const positional = new CoverQuery();
/** `holdCoversIn` with its numbers in the design's order: for the tests and the console. */
export function holdCovers(corners: readonly THREE.Vector3[], heldInv: THREE.Matrix4, freshInv: THREE.Matrix4, half: number, sunDir: THREE.Vector3, heldDepth: number, freshDepth: number, far: number, tune: ShadowPassTune = SHADOW_PASS_TUNE): ShadowReason | '' {
  for (let k = 0; k < 8; k++) positional.corners[k].copy(corners[k]);
  positional.heldInv.copy(heldInv);
  positional.freshInv.copy(freshInv);
  positional.sun.copy(sunDir);
  positional.num[0] = half;
  positional.num[1] = heldDepth;
  positional.num[2] = freshDepth;
  positional.num[3] = far;
  return holdCoversIn(positional, tune);
}

/** Whether a held light's direction is further than `stepDeg` from the direction now. */
export function sunMoved(heldDir: THREE.Vector3, nowDir: THREE.Vector3, stepDeg: number): boolean {
  const la = heldDir.length();
  const lb = nowDir.length();
  if (!(la > 0) || !(lb > 0)) return true;
  const cos = (heldDir.x * nowDir.x + heldDir.y * nowDir.y + heldDir.z * nowDir.z) / (la * lb);
  return cos < Math.cos((stepDeg * Math.PI) / 180);
}

/** `sunMoved` with the step read off the tune, for a frame (no number handed across a call). */
function sunMovedIn(heldDir: THREE.Vector3, nowDir: THREE.Vector3, tune: ShadowPassTune): boolean {
  const la = Math.sqrt(heldDir.x * heldDir.x + heldDir.y * heldDir.y + heldDir.z * heldDir.z);
  const lb = Math.sqrt(nowDir.x * nowDir.x + nowDir.y * nowDir.y + nowDir.z * nowDir.z);
  if (!(la > 0) || !(lb > 0)) return true;
  const cos = (heldDir.x * nowDir.x + heldDir.y * nowDir.y + heldDir.z * nowDir.z) / (la * lb);
  return cos < Math.cos((tune.sunStepDeg * Math.PI) / 180);
}

// ---------------------------------------------------------------------------------------------------------------------
// The movers.
//
// A held map is older than the picture it shades, so a thing that has moved since the map was drawn has its shade in it
// where the thing was. It has the map drawn again for one of two reasons and no other. It **gives** shade in this frame's
// picture: it goes faster than `fastMover`, and its shade (the tube its ball leaves along the sun's light) crosses the
// piece of the world the camera sees through the map's band. Or it **takes** shade: whatever is ridden is shaded by itself (a
// ship by its wings, a mount by its neck and its rider), so where it stands in that piece the map must not be older than half
// a texel of its own move. Both are asked
// of the ball as wide as everywhere it has been since that map was drawn, so no shade is left standing where a hull was.
// What has not moved since a map was drawn is in it exactly, and is no mover to it: a ship parked or let go, and a flying
// one on a frame that took no step of the physics.

/** How many movers a frame lists at most: past it the rest are not listed (the console says so). */
export const MOVERS_MOST = 64;

/** What the game holds of the ground at a place, or null: never made on the spot (`World.groundAtCached`). */
export type GroundRead = (x: number, z: number) => number | null;

/**
 * This frame's movers, what has moved since some map was drawn and gives shade fast or takes it: the ball that holds each,
 * its speed, how far it has gone since each map was drawn, whether it takes the sun's shade, and the cascades it had drawn
 * as a bit each. Filled once a frame by the game, after the shuttles are posed and before `decide`.
 */
export class ShadowMovers {
  n = 0;
  /** Movers the frame would have listed past `MOVERS_MOST`. */
  over = 0;
  readonly x = new Float64Array(MOVERS_MOST);
  readonly y = new Float64Array(MOVERS_MOST);
  readonly z = new Float64Array(MOVERS_MOST);
  readonly r = new Float64Array(MOVERS_MOST);
  readonly speed = new Float64Array(MOVERS_MOST);
  /** Metres: the furthest any point of it can have gone since each cascade's map was last drawn, `CASCADES_MOST` to a mover. */
  readonly gone = new Float64Array(MOVERS_MOST * CASCADES_MOST);
  /** Whether its own shade on itself is kept up with: a ride's is, machine and mount alike. A person's is left to the maps' ages. */
  readonly shaded = new Uint8Array(MOVERS_MOST);
  readonly reached = new Uint8Array(MOVERS_MOST);
  /** What each slot is, for the console: a vehicle, a shuttle, a ride or a figure. */
  readonly kind: string[] = new Array<string>(MOVERS_MOST).fill('');
  /** The frame's step in seconds, for what is posed every frame. */
  readonly dt = new Float64Array(1);
  /**
   * The physics steps the vehicles' places stand at this frame: the step count as the vehicles copied their bodies'
   * places, which the game writes in `stepVehicles` before the frame's own physics step (a body moves only on whole
   * sixtieths of a second, so a hull's speed from its place is timed in the steps it really took, never in frames).
   */
  readonly steps = new Float64Array(1);
  /** How often each cascade has been given to be drawn (`ShadowHold.decide` counts it): what `gone` is counted from. */
  readonly draws = new Uint32Array(CASCADES_MOST);
  /** Written by a source before it lists a thing: its ball's middle in the thing's own frame, and the ball's radius. */
  readonly ball = new Float64Array(4);
  /** Written beside it, and taken back to nought as the thing is listed: how far what is drawn of it has moved against the thing itself (m). */
  readonly stir = new Float64Array(1);
  /** Each thing's place as last listed, by the object that carries it: kept, a thing's first being all that is made. */
  readonly last = new WeakMap<object, Float64Array>();
  readonly ground: GroundRead | null;

  constructor(ground: GroundRead | null = null) {
    this.ground = ground;
  }

  /** Empty for this frame (the caller writes the frame's step into `dt[0]`, so no number crosses a call). */
  begin(): void {
    this.n = 0;
    this.over = 0;
  }

  /** The next slot to write, or -1 when the list is full. */
  take(): number {
    if (this.n >= MOVERS_MOST) {
      this.over++;
      return -1;
    }
    const i = this.n++;
    this.reached[i] = 0;
    return i;
  }
}

/** Each of the six sides of the box the camera sees through a band: how far outside it the ball's middle stands, and how fast that grows along the light. Kept. */
const SIDES = 6;
const outBy = new Float64Array(SIDES);
const outRate = new Float64Array(SIDES);

/**
 * Whether mover `j` has cascade `i`'s map drawn again: whether the held map would show its shade in the wrong place
 * anywhere in this frame's picture. `v` holds the band and the numbers that go with it, `world` the camera's matrix.
 *
 * The ball is put to the band's own box as the camera sees it, its near and far ends and the view's four sides, each side
 * pushed out by the ball's radius. Inside it, a fast mover and a ride gone more than half a texel both draw the map.
 * Outside it, a fast mover does where its middle, moved along the light, comes inside: the box ends that walk by itself, at
 * its own lowest corner at the furthest, so nothing need be guessed where the game holds no ground. Where it holds some, a
 * ball wholly under it where it would first come into the box shades nothing in the box: all that light met the ground on
 * the way, and what lies past that is in the ground's own shade. The ground is read under the middle, where it must stand a
 * radius clear of the ball's top: proof by itself wherever the ground falls no steeper than 52 degrees. And it is read at
 * the four corners of the square round the ball, for a cliff: whichever way its edge runs, an edge that uncovers any of the
 * ball leaves one of those corners over the low ground.
 *
 * Every number stays in this function or in a kept array, so nothing is boxed on its way into a call the engine did not
 * build in. A read of the terrain is several calls deep, and a fraction handed to each is a number made: so it is asked at
 * whole metres, which are handed over as they are (the metre on `clear` and the one on `aside` are for that rounding), and
 * only with `ask`, when no mover has the map drawn without it. What the terrain makes on its way to a height is left: a few
 * dozen bytes a read.
 */
function moverMeets(m: ShadowMovers, j: number, i: number, v: ShadowView, world: THREE.Matrix4, ask: boolean): boolean {
  const gone = m.gone[j * CASCADES_MOST + i];
  if (!(gone > 0)) return false;
  const num = v.num;
  const gives = m.speed[j] > SHADOW_PASS_TUNE.fastMover;
  if (!gives && !(m.shaded[j] === 1 && gone > num[HALF_TEXEL])) return false;
  // The ball as wide as everywhere it has been since the map was drawn, and the blur at its shade's edge.
  const r = m.r[j] + gone + num[SOFT];
  const x = m.x[j];
  const y = m.y[j];
  const z = m.z[j];
  const s = v.sun;
  // Wholly nearer the sun than the cascade's light stands, it is in neither the held map nor a fresh one.
  if (x * s.x + y * s.y + z * s.z - r > num[LIT]) return false;
  // Its middle, and the way the light goes, in the camera's frame: across, up, and out along the view.
  const e = world.elements;
  const dx = x - v.at.x;
  const dy = y - v.at.y;
  const dz = z - v.at.z;
  const cx = dx * e[0] + dy * e[1] + dz * e[2];
  const cy = dx * e[4] + dy * e[5] + dz * e[6];
  const cd = -(dx * e[8] + dy * e[9] + dz * e[10]);
  const lx = -(s.x * e[0] + s.y * e[1] + s.z * e[2]);
  const ly = -(s.x * e[4] + s.y * e[5] + s.z * e[6]);
  const ld = s.x * e[8] + s.y * e[9] + s.z * e[10];
  const tx = num[TANX];
  const ty = num[TANY];
  const rx = r * Math.sqrt(1 + tx * tx);
  const ry = r * Math.sqrt(1 + ty * ty);
  outBy[0] = v.band[0] - cd - r;
  outRate[0] = -ld;
  outBy[1] = cd - v.band[1] - r;
  outRate[1] = ld;
  outBy[2] = cx - tx * cd - rx;
  outRate[2] = lx - tx * ld;
  outBy[3] = -cx - tx * cd - rx;
  outRate[3] = -lx - tx * ld;
  outBy[4] = cy - ty * cd - ry;
  outRate[4] = ly - ty * ld;
  outBy[5] = -cy - ty * cd - ry;
  outRate[5] = -ly - ty * ld;
  // How far along the light the middle comes inside every side, and how far on it leaves one.
  let from = 0;
  let to = Number.POSITIVE_INFINITY;
  let stands = true;
  for (let k = 0; k < SIDES; k++) {
    const by = outBy[k];
    const rate = outRate[k];
    if (by > 0) stands = false;
    if (rate < 0) {
      const t = -by / rate;
      if (t > from) from = t;
    } else if (rate > 0) {
      const t = -by / rate;
      if (t < to) to = t;
    } else if (by > 0) return false;
  }
  if (stands) return true;
  if (!ask || !gives || !(from <= to)) return false;
  const ground = m.ground;
  if (!ground) return true;
  const gx = x - s.x * from;
  const gz = z - s.z * from;
  const clear = y - s.y * from + 2 * r + 1;
  const aside = r + 1;
  // The middle, then the square's corners.
  for (let k = 0; k < 5; k++) {
    const h = ground(Math.round(k === 0 ? gx : k < 3 ? gx - aside : gx + aside) | 0, Math.round(k === 0 ? gz : k % 2 === 1 ? gz - aside : gz + aside) | 0);
    if (h === null || !(h >= clear)) return true;
  }
  return false;
}

/** Indices into a thing's kept record: whether its last place is known, the step count then, the speed its places last gave, its ball's middle, its three axes, and per cascade how often it had been drawn and how far the thing has gone since. */
const AT_KNOWN = 0;
const AT_STEPS = 1;
const AT_SPEED = 2;
const AT_X = 3;
const AT_Y = 4;
const AT_Z = 5;
const AT_AXES = 6;
const AT_DRAWS = 15;
const AT_GONE = AT_DRAWS + CASCADES_MOST;
const AT_LENGTH = AT_GONE + CASCADES_MOST;
/** Where a matrix keeps its three axes. */
const AXES = new Uint8Array([0, 1, 2, 4, 5, 6, 8, 9, 10]);

/** A thing not in the picture: its last place is forgotten, so it has gone nowhere when it comes back. */
function forget(out: ShadowMovers, o: THREE.Object3D): void {
  const at = out.last.get(o);
  if (at) at[AT_KNOWN] = 0;
}

/**
 * One thing that may have moved, by the very matrix it is drawn with (worked out from its parents now, for a joint its
 * mixer posed after the frame's last walk), with its ball in `out.ball`. How far any point of it can have gone since it
 * was last listed is how far the ball's middle went and what the turn swept at the ball's edge; that is added up for each
 * cascade from the last time its map was given to be drawn, and the thing takes a slot if any of the sums is not nought and
 * it either takes the sun's shade or goes fast enough for its own to be kept up with.
 *
 * Its speed is what its places give, never what it says of itself: a ship let go, held in a jump or pressed against a
 * wall still says its cruise. A body moves only on whole sixtieths of a second and a hull copies its body's place before
 * the frame's physics step, so a hull the physics moves (`stepped`) is timed in the steps between its two places
 * (`out.steps`): timed in frames, one at 10 m/s read 24 m/s on the frames a 144 Hz frame took a step. A frame that saw no
 * step keeps the speed the last one gave, and a step that moved it nowhere says it stands. Anything else is timed in the
 * frame's own step.
 */
function listMoved(out: ShadowMovers, o: THREE.Object3D, kind: string, shaded: boolean, stepped: boolean): void {
  let at = out.last.get(o);
  if (!at) {
    at = new Float64Array(AT_LENGTH);
    out.last.set(o, at);
  }
  o.updateWorldMatrix(true, false);
  const e = o.matrixWorld.elements;
  const b = out.ball;
  const x = e[0] * b[0] + e[4] * b[1] + e[8] * b[2] + e[12];
  const y = e[1] * b[0] + e[5] * b[1] + e[9] * b[2] + e[13];
  const z = e[2] * b[0] + e[6] * b[1] + e[10] * b[2] + e[14];
  const r = b[3];
  const dt = out.dt[0];
  const steps = out.steps[0];
  const known = at[AT_KNOWN] === 1;
  const stir = out.stir[0];
  out.stir[0] = 0;
  let went = 0;
  let speed = 0;
  if (known) {
    const dx = x - at[AT_X];
    const dy = y - at[AT_Y];
    const dz = z - at[AT_Z];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    // A turn moves the ends of the three axes by squares that add up to twice the square of the most it moves any point a
    // metre out from the middle.
    let turn = 0;
    for (let k = 0; k < 9; k++) {
      const a = e[AXES[k]] - at[AT_AXES + k];
      turn += a * a;
    }
    went = d + r * Math.sqrt(turn / 2) + stir;
    const took = steps - at[AT_STEPS];
    if (stepped && took > 0) speed = d / (took * FIXED_DT);
    else if (stepped && d === 0) speed = at[AT_SPEED];
    else if (dt > 0) speed = d / dt;
  }
  at[AT_KNOWN] = 1;
  at[AT_STEPS] = steps;
  at[AT_SPEED] = speed;
  at[AT_X] = x;
  at[AT_Y] = y;
  at[AT_Z] = z;
  for (let k = 0; k < 9; k++) at[AT_AXES + k] = e[AXES[k]];
  let moved = false;
  for (let i = 0; i < CASCADES_MOST; i++) {
    // Given to be drawn since it was last listed, so drawn with the thing where it was listed then: counted from there.
    const draws = out.draws[i];
    if (!known || at[AT_DRAWS + i] !== draws) {
      at[AT_DRAWS + i] = draws;
      at[AT_GONE + i] = 0;
    }
    at[AT_GONE + i] += went;
    if (at[AT_GONE + i] > 0) moved = true;
  }
  if (!moved || !(shaded || speed > SHADOW_PASS_TUNE.fastMover)) return;
  const j = out.take();
  if (j < 0) return;
  out.x[j] = x;
  out.y[j] = y;
  out.z[j] = z;
  out.r[j] = r;
  out.speed[j] = speed;
  out.shaded[j] = shaded ? 1 : 0;
  out.kind[j] = kind;
  for (let i = 0; i < CASCADES_MOST; i++) out.gone[j * CASCADES_MOST + i] = at[AT_GONE + i];
}

// The three sources a frame's movers are listed from, each a pure walk over records of the shapes the game keeps, so a
// node test runs the very rules the world, the shuttles and the peers run (`shadowMovers.test.ts`).

/** A vehicle as the movers' list reads it: the group it is drawn by, and its model's box in that group's frame. */
export interface VehicleMoverSource {
  readonly group: THREE.Object3D;
  readonly spec: { readonly bounds: { readonly min: readonly number[]; readonly max: readonly number[] } };
  readonly disposed: boolean;
  /** Something writes its pose every frame (a landing, a dock, a carrier, a jump: `Vehicle.hold`), so it moves on frames rather than on the physics' steps. */
  readonly holding: boolean;
  /** Drawn between the physics' steps (the race drive's grip handling), so it moves on every frame too. */
  readonly between?: boolean;
  /** How far past its box it may be drawn (m), and how far what is drawn of it has moved against its group since the frame before: a pod's pieces on their springs. */
  readonly swing?: number;
  readonly stir?: number;
}

/** The world's vehicles, machines and mounts, each in the ball round its model's own box. Every one takes the sun's shade (`Garage.model`), so the maps are kept up with its own shade on itself. */
export function listVehicleMovers(out: ShadowMovers, list: readonly VehicleMoverSource[]): void {
  const b = out.ball;
  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    if (v.disposed) continue;
    if (!v.group.visible) {
      forget(out, v.group);
      continue;
    }
    const lo = v.spec.bounds.min;
    const hi = v.spec.bounds.max;
    const w = (hi[0] - lo[0]) / 2;
    const h = (hi[1] - lo[1]) / 2;
    const l = (hi[2] - lo[2]) / 2;
    b[0] = lo[0] + w;
    b[1] = lo[1] + h;
    b[2] = lo[2] + l;
    b[3] = Math.sqrt(w * w + h * h + l * l) + (v.swing ?? 0);
    out.stir[0] = v.stir ?? 0;
    listMoved(out, v.group, 'vehicle', true, !v.holding && !v.between);
  }
}

/** A stood shuttle as the movers' list reads it (`ShuttleRigs`' record). */
export interface ShuttleMoverSource {
  readonly shown: boolean;
  readonly role: string;
  readonly body: THREE.Object3D;
  readonly radius: number;
}

/** A stood shuttle in flight, in a ball round its body joint twice its biggest piece's half-diagonal; one on its pad or not shown is no mover. */
export function listShuttleMover(out: ShadowMovers, s: ShuttleMoverSource): void {
  if (!s.shown || s.role === 'ground') {
    forget(out, s.body);
    return;
  }
  const b = out.ball;
  b[0] = 0;
  b[1] = 0;
  b[2] = 0;
  b[3] = 2 * s.radius;
  listMoved(out, s.body, 'shuttle', true, false);
}

/** Another player as the movers' list reads them (`RemotePlayers`' record): their figure and the picture of their ride. */
export interface PeerMoverSource {
  readonly group: THREE.Object3D;
  readonly vehicle: { readonly obj: THREE.Object3D | null; readonly box: { readonly half: readonly number[]; readonly mid: readonly number[] } | null; readonly swing?: number; readonly stir?: number } | null;
}

/** A shown peer: their figure (a friend swinging on a rope at 35 m/s counts), and their ride in the ball round its picture's own box. */
export function listPeerMover(out: ShadowMovers, r: PeerMoverSource): void {
  const ride = r.vehicle ? r.vehicle.obj : null;
  if (!r.group.visible) {
    forget(out, r.group);
    if (ride) forget(out, ride);
    return;
  }
  const b = out.ball;
  b[0] = 0;
  b[1] = 1;
  b[2] = 0;
  b[3] = 1.3;
  listMoved(out, r.group, 'figure', false, false);
  if (!ride) return;
  const box = r.vehicle!.box;
  if (box) {
    const h = box.half;
    b[0] = box.mid[0];
    b[1] = box.mid[1];
    b[2] = box.mid[2];
    b[3] = Math.sqrt(h[0] * h[0] + h[1] * h[1] + h[2] * h[2]) + (r.vehicle!.swing ?? 0);
    out.stir[0] = r.vehicle!.stir ?? 0;
  } else b[3] = 2;
  listMoved(out, ride, 'ride', true, false);
}

// ---------------------------------------------------------------------------------------------------------------------
// The decision.

/** The cascades' state a decision reads: when each map was drawn, whether it has one and a pose, dirty, and the guards' answers. Kept. */
export class CascadeClock {
  n = 3;
  readonly now = new Float64Array(1);
  readonly drawnAt = new Float64Array(CASCADES_MOST);
  readonly valid = new Uint8Array(CASCADES_MOST);
  readonly hasMap = new Uint8Array(CASCADES_MOST);
  readonly dirty = new Uint8Array(CASCADES_MOST);
  /** Each cascade's guard refusal this frame ('' for none, or not asked). */
  readonly guard: (ShadowReason | '')[] = ['', '', '', ''];
}

/**
 * Which cascades are drawn this frame, into `out` by reason, answering how many: one with no record or no map
 * (`first`), one made dirty (`dirty`), every cascade with `cadence` off or an age of nought (`age`, never staggered), one
 * a guard refused (its reason), one whose map would be shown at its age or older (`age`), else `held`. Then the
 * stagger: of the cascades after the first due by age alone with an age above nought, at most one is drawn, the one
 * whose map is older, the others held a frame; a dirty or refused cascade is never held back.
 */
export function dueCascades(s: CascadeClock, now: number, tune: ShadowPassTune, out: ShadowReason[]): number {
  s.now[0] = now;
  return dueIn(s, tune, out);
}

function dueIn(s: CascadeClock, tune: ShadowPassTune, out: ShadowReason[]): number {
  const now = s.now[0];
  const ages = tune.maxAgeMs;
  for (let i = 0; i < s.n; i++) {
    const limit = i < ages.length ? ages[i] : 0;
    let r: ShadowReason;
    if (!s.valid[i] || !s.hasMap[i]) r = 'first';
    else if (s.dirty[i]) r = 'dirty';
    else if (!tune.cadence || !(limit > 0)) r = 'age';
    else if (s.guard[i] !== '') r = s.guard[i] as ShadowReason;
    else if (now - s.drawnAt[i] >= limit) r = 'age';
    else r = 'held';
    out[i] = r;
  }
  if (tune.cadence && tune.stagger) {
    let keep = -1;
    for (let i = 1; i < s.n; i++) {
      if (out[i] !== 'age' || !(i < ages.length && ages[i] > 0) || !s.valid[i] || !s.hasMap[i] || s.dirty[i]) continue;
      if (keep < 0) keep = i;
      else if (s.drawnAt[i] < s.drawnAt[keep]) {
        out[keep] = 'held';
        keep = i;
      } else out[i] = 'held';
    }
  }
  let count = 0;
  for (let i = 0; i < s.n; i++) if (out[i] !== 'held') count++;
  return count;
}

/**
 * The light frame a shadow camera at `pos` looking at `target` stands in, inverted, into `out`: three's camera `lookAt`
 * with the world's up (its axes, and its nudge where the view runs straight up or down), the place, then the inverse of a
 * turn and a place, which is the turn's transpose and the place carried back through it. Written out rather than
 * `Matrix4.lookAt`, `setPosition` and `invert`, because `lookAt`'s `normalize` hands its length across a call the
 * compiler does not build in, which made a number on every guarded cascade every frame.
 */
function lookInverse(pos: THREE.Vector3, target: THREE.Vector3, out: THREE.Matrix4): void {
  // z: from the target to the eye.
  let zx = pos.x - target.x;
  let zy = pos.y - target.y;
  let zz = pos.z - target.z;
  let zl = zx * zx + zy * zy + zz * zz;
  if (zl === 0) {
    zz = 1;
    zl = 1;
  }
  let k = 1 / Math.sqrt(zl);
  zx *= k;
  zy *= k;
  zz *= k;
  // x: up (0, 1, 0) across z.
  let xx = zz;
  let xy = 0;
  let xz = -zx;
  let xl = xx * xx + xz * xz;
  if (xl === 0) {
    // The view runs straight along up: three nudges z along its own z and tries again.
    zz += 0.0001;
    k = 1 / Math.sqrt(zx * zx + zy * zy + zz * zz);
    zx *= k;
    zy *= k;
    zz *= k;
    xx = zz;
    xy = 0;
    xz = -zx;
    xl = xx * xx + xz * xz;
  }
  k = xl > 0 ? 1 / Math.sqrt(xl) : 1;
  xx *= k;
  xy *= k;
  xz *= k;
  // y: z across x.
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const te = out.elements;
  te[0] = xx;
  te[4] = xy;
  te[8] = xz;
  te[12] = -(xx * pos.x + xy * pos.y + xz * pos.z);
  te[1] = yx;
  te[5] = yy;
  te[9] = yz;
  te[13] = -(yx * pos.x + yy * pos.y + yz * pos.z);
  te[2] = zx;
  te[6] = zy;
  te[10] = zz;
  te[14] = -(zx * pos.x + zy * pos.y + zz * pos.z);
  te[3] = 0;
  te[7] = 0;
  te[11] = 0;
  te[15] = 1;
}

const tmpDir = new THREE.Vector3();
const tmpOff = new THREE.Vector3();

/** What a CSM is to the hold: its breaks and the way its light points. */
export interface HoldCsm {
  breaks: readonly number[];
  maxFar: number;
  lightDirection: THREE.Vector3;
}

/**
 * The cascades' holds: per cascade where its map was drawn from and when, dirty or not, and why it was drawn last; the
 * view the guards read; what the console reports. `decide` after `csm.update()` and before `refreshCascadeBoxes`; `drawn`
 * after each shadow pass (the portal renderer's hooks); `dirtyAll` for the world's own events. On WebGPU (the GPU port's
 * pass 1, wave 3) the world's one hold is handed the cascade lights of three's `CSMShadowNode` instead, which draws them
 * inside the render: `decide` runs there once a game frame, right after three's own fit (`src/core/gpu/heldCsm.ts`), each
 * draw is told as it is made (`drawnOne`) and a cascade asked and never drawn found before the next decision
 * (`undrawnDirty`).
 */
export class ShadowHold {
  /** The lights it holds (the CSM's, handed over as it is made). */
  lights: readonly THREE.DirectionalLight[] = [];
  readonly clock = new CascadeClock();
  readonly view = new ShadowView();
  /** Where each cascade's light and target stood when its map was drawn. */
  readonly pos: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  readonly tgt: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** Each cascade's decision this frame. */
  readonly reason: ShadowReason[] = ['first', 'first', 'first', 'first'];
  /** Whether each is held this frame. */
  readonly held = new Uint8Array(CASCADES_MOST);
  /** Each held cascade's light off this frame's fit: metres across the light, and along the sun (+ toward it). */
  readonly offset = new Float64Array(CASCADES_MOST * 2);
  private readonly cover = new CoverQuery();
  /** Decisions made, for the console and the tests. */
  decisions = 0;
  /** Holds a guard refused this frame (the frame report's `holds refused`). */
  refusedNow = 0;
  // The rolling second the console reads: draws a cascade, decisions by reason, and frames.
  private windowFrom = Number.NaN;
  private windowFrames = 0;
  private readonly windowDraws = new Uint32Array(CASCADES_MOST);
  private readonly windowReasons = new Uint32Array(SHADOW_REASONS.length);
  /** Draws a second by cascade, decisions a second by reason, and frames a second, over the last whole second. */
  readonly drawsPerSecond = new Float64Array(CASCADES_MOST);
  readonly reasonsPerSecond = new Float64Array(SHADOW_REASONS.length);
  readonly framesPerSecond = new Float64Array(1);

  /** The lights it holds, from now on. */
  bind(lights: readonly THREE.DirectionalLight[]): void {
    this.lights = lights;
    this.clock.n = Math.min(CASCADES_MOST, lights.length);
  }

  /**
   * This frame's decision, after `csm.update()` has fitted every light to the view and before anything reads a cascade:
   * the guards worked out for every cascade that could be held, `dueCascades`, then each light's `autoUpdate` written
   * (true for a cascade drawn this frame, which also gets `needsUpdate` so `drawn` can tell it was drawn; false for one
   * held, whose light and target are put back where its map was drawn from). Answers how many cascades are drawn.
   */
  decide(lights: readonly THREE.DirectionalLight[], csm: HoldCsm, camera: THREE.PerspectiveCamera, now: number, movers: ShadowMovers | null): number {
    if (lights !== this.lights) this.bind(lights);
    const t = SHADOW_PASS_TUNE;
    const c = this.clock;
    c.now[0] = now;
    const v = this.view;
    const e = camera.matrixWorld.elements;
    // Every length worked out here, never through `normalize`, which hands it across a call (see `lookInverse`).
    v.at.x = e[12];
    v.at.y = e[13];
    v.at.z = e[14];
    const p = camera.projectionMatrix.elements;
    v.num[TANX] = 1 / p[0];
    v.num[TANY] = 1 / p[5];
    v.num[NEAR] = camera.near;
    v.num[FAR] = camera.far < csm.maxFar ? camera.far : csm.maxFar;
    const ld = csm.lightDirection;
    const sl = Math.sqrt(ld.x * ld.x + ld.y * ld.y + ld.z * ld.z);
    const sk = sl > 0 ? -1 / sl : 0;
    v.sun.x = ld.x * sk;
    v.sun.y = ld.y * sk;
    v.sun.z = ld.z * sk;
    if (movers) for (let j = 0; j < movers.n; j++) movers.reached[j] = 0;
    const ages = t.maxAgeMs;
    for (let i = 0; i < c.n; i++) {
      const l = lights[i];
      c.hasMap[i] = l.shadow.map !== null ? 1 : 0;
      c.guard[i] = '';
      this.offset[i * 2] = 0;
      this.offset[i * 2 + 1] = 0;
      const limit = i < ages.length ? ages[i] : 0;
      if (!t.cadence || !(limit > 0) || !c.valid[i] || !c.hasMap[i] || c.dirty[i]) continue;
      c.guard[i] = this.guard(i, l, csm, camera, movers);
    }
    const drawn = dueIn(c, t, this.reason);
    let refused = 0;
    for (let i = 0; i < c.n; i++) {
      const l = lights[i];
      const s = l.shadow;
      if (c.guard[i] !== '' && this.reason[i] === c.guard[i]) refused++;
      if (this.reason[i] === 'held') {
        s.autoUpdate = false;
        s.needsUpdate = false;
        l.position.copy(this.pos[i]);
        l.target.position.copy(this.tgt[i]);
        this.held[i] = 1;
      } else {
        s.autoUpdate = true;
        s.needsUpdate = true;
        this.held[i] = 0;
        if (movers) movers.draws[i]++;
      }
      this.windowReasons[REASON_INDEX[this.reason[i]]]++;
    }
    this.refusedNow = refused;
    this.decisions++;
    this.roll(now);
    return drawn;
  }

  /** One cascade's guards: the sun, the band's cover across the light and in depth, then the movers. */
  private guard(i: number, l: THREE.DirectionalLight, csm: HoldCsm, camera: THREE.PerspectiveCamera, movers: ShadowMovers | null): ShadowReason | '' {
    const t = SHADOW_PASS_TUNE;
    const v = this.view;
    const pos = this.pos[i];
    const tgt = this.tgt[i];
    tmpDir.subVectors(tgt, pos);
    if (sunMovedIn(tmpDir, csm.lightDirection, t)) return 'sun';
    bandInto(csm.breaks, v, i);
    const q = this.cover;
    bandCornersInto(camera.matrixWorld, v, q.corners);
    lookInverse(l.position, l.target.position, q.freshInv);
    lookInverse(pos, tgt, q.heldInv);
    q.sun.copy(v.sun);
    const s = v.sun;
    const cam = l.shadow.camera;
    q.num[0] = cam.right;
    q.num[1] = pos.x * s.x + pos.y * s.y + pos.z * s.z;
    q.num[2] = l.position.x * s.x + l.position.y * s.y + l.position.z * s.z;
    q.num[3] = cam.far;
    // How far the held light stands off this frame's fit, for the console.
    tmpOff.subVectors(pos, l.position);
    const along = tmpOff.x * s.x + tmpOff.y * s.y + tmpOff.z * s.z;
    // Written out, never `lengthSq()`: its answer handed back across a call the compiler did not build in made a number on
    // each guarded cascade, every frame, in one process of twelve (the GPU port's pass 1, wave 3); the same sum to the bit.
    const across2 = tmpOff.x * tmpOff.x + tmpOff.y * tmpOff.y + tmpOff.z * tmpOff.z - along * along;
    this.offset[i * 2] = across2 > 0 ? Math.sqrt(across2) : 0;
    this.offset[i * 2 + 1] = along;
    const r = holdCoversIn(q, t);
    if (r !== '') return r;
    if (movers) {
      const texel = (cam.right - cam.left) / l.shadow.mapSize.width;
      v.num[HALF_TEXEL] = texel / 2;
      v.num[SOFT] = texel * (l.shadow.radius + 1);
      v.num[LIT] = (q.num[1] > q.num[2] ? q.num[1] : q.num[2]) - cam.near;
      // Those that stand in the picture first, every one marked; the ground is asked of the rest only where none does, and
      // only till one has the map drawn.
      let met = false;
      for (let j = 0; j < movers.n; j++) {
        if (!moverMeets(movers, j, i, v, camera.matrixWorld, false)) continue;
        movers.reached[j] |= 1 << i;
        met = true;
      }
      for (let j = 0; j < movers.n && !met; j++) {
        if (!moverMeets(movers, j, i, v, camera.matrixWorld, true)) continue;
        movers.reached[j] |= 1 << i;
        met = true;
      }
      if (met) return 'mover';
    }
    return '';
  }

  /**
   * After a shadow pass, or a frame with none: each cascade three drew (asked by `decide` and its `needsUpdate` cleared
   * by three, or asked and drawn by a draw no `decide` preceded) records the pose it was drawn from and when; one asked
   * and not drawn (a pass that stopped before it) is made dirty. A frame with no shadow pass (`drewPass` false) and a
   * whole draw outside a frame (`whole`, `drawShadowsOnly`) make every cascade dirty.
   */
  drawn(lights: readonly THREE.DirectionalLight[], drewPass: boolean, whole: boolean): void {
    if (lights !== this.lights) this.bind(lights);
    if (!drewPass || whole) {
      this.dirtyAll();
      return;
    }
    const c = this.clock;
    for (let i = 0; i < c.n; i++) {
      const l = lights[i];
      const s = l.shadow;
      if (!s.autoUpdate) continue;
      if (s.needsUpdate || s.map === null) {
        c.dirty[i] = 1;
        continue;
      }
      this.pos[i].copy(l.position);
      this.tgt[i].copy(l.target.position);
      c.valid[i] = 1;
      c.dirty[i] = 0;
      c.drawnAt[i] = c.now[0];
      this.windowDraws[i]++;
    }
  }

  /**
   * One cascade three has just drawn, told by the draw itself rather than read after a pass (on WebGPU, where three draws
   * the cascades inside the render: a wrap of each cascade's own `updateShadow`, `src/core/gpu/heldCsm.ts`): the pose its
   * map was drawn from and when, as `drawn` records a cascade a pass drew. The WebGL path never calls it.
   */
  drawnOne(i: number): void {
    const c = this.clock;
    if (!(i >= 0 && i < c.n)) return;
    const l = this.lights[i];
    if (!l) return;
    this.pos[i].copy(l.position);
    this.tgt[i].copy(l.target.position);
    c.valid[i] = 1;
    c.dirty[i] = 0;
    c.drawnAt[i] = c.now[0];
    this.windowDraws[i]++;
  }

  /**
   * Where each draw is told as it is made (`drawnOne`), the other half of `drawn`, before the next decision: each cascade
   * the last decision asked for that three never drew (its `needsUpdate` still standing, as three clears it only as it
   * draws) is made dirty. It records nothing, so a `dirtyAll` made since a draw stands. The WebGL path never calls it.
   */
  undrawnDirty(): void {
    const c = this.clock;
    for (let i = 0; i < c.n; i++) {
      const l = this.lights[i];
      if (!l) continue;
      const s = l.shadow;
      if (s.autoUpdate && s.needsUpdate) c.dirty[i] = 1;
    }
  }

  /** Every cascade drawn wherever the next draw comes from: dirty, and every light's `autoUpdate` true. */
  dirtyAll(): void {
    const c = this.clock;
    for (let i = 0; i < c.n; i++) {
      c.dirty[i] = 1;
      const l = this.lights[i];
      if (l) l.shadow.autoUpdate = true;
    }
  }

  /** The rolling second: counts turned into rates once a second has gone by. */
  private roll(now: number): void {
    if (!(this.windowFrom === this.windowFrom)) this.windowFrom = now;
    this.windowFrames++;
    const span = now - this.windowFrom;
    if (span < 1000) return;
    const k = 1000 / span;
    for (let i = 0; i < CASCADES_MOST; i++) {
      this.drawsPerSecond[i] = this.windowDraws[i] * k;
      this.windowDraws[i] = 0;
    }
    for (let i = 0; i < SHADOW_REASONS.length; i++) {
      this.reasonsPerSecond[i] = this.windowReasons[i] * k;
      this.windowReasons[i] = 0;
    }
    this.framesPerSecond[0] = this.windowFrames * k;
    this.windowFrames = 0;
    this.windowFrom = now;
  }

  /** For the console: each cascade's age now and its limit, how often it was drawn a second, held or not and why, its offset. */
  report(now: number): { frameRate: number; cascades: { age: number; limit: number; perSecond: number; held: boolean; reason: ShadowReason; offAcross: number; offAlong: number }[]; refusedPerSecond: Record<string, number> } {
    const c = this.clock;
    const r1 = (x: number) => Number(x.toFixed(1));
    const cascades = [];
    for (let i = 0; i < c.n; i++) {
      cascades.push({ age: c.valid[i] ? r1(now - c.drawnAt[i]) : -1, limit: SHADOW_PASS_TUNE.maxAgeMs[i] ?? 0, perSecond: r1(this.drawsPerSecond[i]), held: this.held[i] === 1, reason: this.reason[i], offAcross: r1(this.offset[i * 2]), offAlong: r1(this.offset[i * 2 + 1]) });
    }
    const refusedPerSecond: Record<string, number> = {};
    for (const k of ['cover', 'deep', 'high', 'sun', 'mover', 'dirty', 'first'] as const) refusedPerSecond[k] = r1(this.reasonsPerSecond[REASON_INDEX[k]]);
    return { frameRate: r1(this.framesPerSecond[0]), cascades, refusedPerSecond };
  }
}
