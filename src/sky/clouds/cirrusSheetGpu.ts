// The high clouds' sheet on the card (`cirrusSheet.ts` says what the sheet is and holds its functions): its seven pictures loaded and let
// go, the frame's numbers, and the pieces of graph the clouds' own programs are built with.
//
//   - **the pictures** (`sheetPictures`): one array picture of seven layers and eleven sizes, fetched and unpacked by a worker
//     (`cirrusWorker.ts`) and handed to the card a layer a turn, only for a sky that holds a layer of ice (`cloudLayers.ts`'
//     `sheetLayerOf`), behind its loading screen;
//   - **the frame** (`sheetFrame`): the look (`CIRRUS_NOW`), the seven frames, the heights and which lights are up, written in place;
//   - **the graphs**: `sheetOver` (the composite's: what the sheet hides and the light it sends, hazed), `sheetHides` (the motion's and the
//     flare's: what it hides alone, from smaller sizes of the pictures), `sheetShadeAt` (the light bake's: what it lets through to the
//     clouds and the ground).
//
// Each program that draws the sheet is a twin of the program without it, built with it and drawn in its place only while a sheet stands
// (`SHEET_NOW.on`), so a sky without one draws the programs it always did. Nothing here keeps anything from one frame to the next.

import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { liveTexture } from '../../core/gpu/gpuGround.ts';
import { storedOf } from '../../core/gpu/gpuChain.ts';
import { AIR, type AirAsk } from '../air/airApi.ts';
import { airTerms } from '../air/airHaze.ts';
import { ambientShareOf } from './cloudLight.ts';
import { CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS, CLOUD_TYPES, STACK_BASE, STACK_COUNT, STACK_COVER, STACK_CUT0, STACK_CUT1, STACK_DENSITY, STACK_TYPE0, STACK_WIND, sheetSlotOf, type CloudMapFace } from './cloudLayers.ts';
import { CLOUD_SCALE } from './cloudScale.ts';
import { CIRRUS_AT, CIRRUS_KEYS, CIRRUS_NOW } from './cloudSheets.ts';
import {
  HIGH_MIPS, HIGH_SIZE, SHEET_COUNT, SHEET_FRAME_FLOATS, SHEET_PATCH, SHEET_PEAK, SHEET_PLACE, SHEET_PLANET, SHEET_ROUND, highLevelBytes, sheetBeamOf, sheetCoverOf, sheetCoverRoundOf,
  sheetDepthOfStored, sheetFootprintOf, sheetHitOf, sheetIceOf, sheetLightOf, sheetPatchOf, sheetPlanOf, sheetSideOf, sheetSlantOf, sheetSunOf, sheetUvOf, sheetVeilsBehind, writeSheetFrame,
  type SheetLook, type SheetOps, type SheetPlan,
} from './cirrusSheet.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { If, abs, dot, float, int, log2, max, mix, normalize, renderGroup, select, smoothstep, sqrt, uniform, vec2, vec3, vec4 } = TSL as Any;

// ---------------------------------------------------------------- the pictures

/** The seven pictures on the card, or null: every program that draws the sheet reads them through this. */
export const SHEET_PICTURES: { value: THREE.Texture | null } = { value: null };

/** What loading them did, for `__debug.clouds()`: the longest turn is the most the main thread was held at once. */
export const SHEET_LOAD = { state: 'none' as 'none' | 'loading' | 'here' | 'failed', why: '', blocks: true, fetchMs: 0, unpackMs: 0, longestTurnMs: 0, loads: 0, megabytes: 0 };

/** The longest a loading screen waits for them (ms): past it the world opens, and the sheet comes in when they are here. */
const SCREEN_WAIT = 10000;
/** The longest the file is waited for (ms). */
const FETCH_WAIT = 120000;

/** What stands in the pictures' place while they are not here: a texel of no ice a layer. */
let standIn: THREE.DataArrayTexture | null = null;
function noIce(): THREE.DataArrayTexture {
  if (!standIn) {
    standIn = new THREE.DataArrayTexture(new Uint8Array(SHEET_COUNT), 1, 1, SHEET_COUNT);
    standIn.format = THREE.RedFormat;
    lie(standIn);
    standIn.needsUpdate = true;
  }
  return standIn;
}
function lie(t: THREE.Texture): void {
  t.name = 'fx.gpu.clouds.high';
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 16;
  t.generateMipmaps = false;
}

const turn = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

/** The unpacked sizes onto the card, one picture a turn (11 MB, or 22 for a card that reads no blocks); null where they were let go meanwhile. */
async function ontoCard(renderer: Any, levels: Uint8Array[], blocks: boolean, live: () => boolean): Promise<THREE.Texture | null> {
  const sizes = levels.map((_, l) => ({ data: null as never, width: HIGH_SIZE >> l, height: HIGH_SIZE >> l }));
  const t = blocks ? new THREE.CompressedArrayTexture(sizes, HIGH_SIZE, HIGH_SIZE, SHEET_COUNT, THREE.RED_RGTC1_Format as never, THREE.UnsignedByteType) : new THREE.DataArrayTexture(null, HIGH_SIZE, HIGH_SIZE, SHEET_COUNT);
  if (!blocks) {
    t.format = THREE.RedFormat;
    (t as Any).mipmaps = sizes;
  }
  lie(t);
  // Three makes the picture and writes nothing into it (its data are not three's to hand over: it would write all seven at once).
  t.source.dataReady = false;
  t.needsUpdate = true;
  renderer.initTexture(t);
  const card = renderer.backend.get(t).texture;
  const queue = renderer.backend.device.queue;
  for (let k = 0; k < SHEET_COUNT; k++) {
    await turn();
    if (!live()) {
      t.dispose();
      return null;
    }
    const t0 = performance.now();
    for (let l = 0; l < HIGH_MIPS; l++) {
      const w = HIGH_SIZE >> l;
      const bytes = blocks ? highLevelBytes(l) : w * w;
      const row = blocks ? (w / 4) * 8 : w;
      queue.writeTexture({ texture: card, mipLevel: l, origin: { x: 0, y: 0, z: k } }, levels[l], { offset: k * bytes, bytesPerRow: row, rowsPerImage: bytes / row }, { width: w, height: w, depthOrArrayLayers: 1 });
    }
    SHEET_LOAD.longestTurnMs = Math.max(SHEET_LOAD.longestTurnMs, performance.now() - t0);
  }
  return t;
}

let asked = 0;
let job: Promise<void> | null = null;

/**
 * The pictures wanted, or not: asked for once however often it is called, kept from one world to the next where both want them, let go
 * (`want` false) where no world does. `again` tries a file that could not be had once more (an arrival's). Answers when they are here or
 * cannot be; without them the sheet is not drawn, and one line of the console says why.
 */
export function sheetPictures(renderer: Any, want: boolean, again = false): Promise<void> {
  if (!want) {
    asked++;
    job = null;
    SHEET_LOAD.state = 'none';
    const t = SHEET_PICTURES.value;
    SHEET_PICTURES.value = null;
    t?.dispose();
    return Promise.resolve();
  }
  if (job && !(again && SHEET_LOAD.state === 'failed')) return job;
  // (The node tests' worlds have no worker, no card and no sheet.)
  if (typeof Worker === 'undefined' || !renderer?.backend) return Promise.resolve();
  const mine = ++asked;
  const live = (): boolean => mine === asked;
  const L = SHEET_LOAD;
  L.state = 'loading';
  L.why = '';
  L.longestTurnMs = 0;
  L.blocks = renderer.hasFeature('texture-compression-bc') === true;
  const run = async (): Promise<void> => {
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
    const worker = new Worker(new URL('./cirrusWorker.ts', import.meta.url), { type: 'module' });
    try {
      const got = await new Promise<{ levels?: Uint8Array[]; error?: string; fetchMs: number; unpackMs: number }>((done, fail) => {
        worker.onmessage = (e) => done(e.data);
        worker.onerror = (e) => fail(new Error(e.message || 'the worker did not start'));
        worker.postMessage({ url: new URL(`${base}clouds/high/high.bin`, location.href).href, blocks: L.blocks, waitMs: FETCH_WAIT });
      });
      if (!got.levels) throw new Error(got.error);
      if (!live()) return;
      const t = await ontoCard(renderer, got.levels, L.blocks, live);
      if (!t) return;
      SHEET_PICTURES.value = t;
      L.state = 'here';
      L.fetchMs = Math.round(got.fetchMs);
      L.unpackMs = Math.round(got.unpackMs);
      L.megabytes = Math.round(got.levels.reduce((a, b) => a + b.length, 0) / 1e5) / 10;
      L.loads++;
    } finally {
      worker.terminate();
    }
  };
  job = run().catch((e: unknown) => {
    if (!live()) return;
    L.state = 'failed';
    L.why = String(e);
    console.warn(`clouds: the high clouds' pictures could not be had, so no high ice cloud is drawn: ${L.why}`);
  });
  return job;
}

/** A loading screen's wait for the pictures asked for: until they are here or cannot be, and `SCREEN_WAIT` at the most. */
export async function sheetPicturesSettled(): Promise<void> {
  if (job) await Promise.race([job, new Promise<void>((done) => setTimeout(done, SCREEN_WAIT))]);
}

// ---------------------------------------------------------------- the frame's numbers

/** Whether a sheet stands this frame, and the slot of the stack it is. */
export const SHEET_NOW = { on: false, slot: -1 };

const v4 = (): THREE.Vector4 => new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
const LOOKS = Math.ceil(CIRRUS_KEYS.length / 4);
/** What the sheet's graphs read, written in place once a frame (`sheetFrame`). */
export const SHEET_U = {
  /** `CIRRUS_NOW` in its order, four a vector (the thickness times the layer's own density). */
  look: Array.from({ length: LOOKS }, v4),
  /** `writeSheetFrame`'s, four a picture. */
  frames: Array.from({ length: SHEET_COUNT + 1 }, v4),
  /** (the eye's height over the air's datum, the sheet's, half the depth it fades over, the layer's mean cover now): metres. */
  at: v4(),
  /** The sheet over the eye and the sheet under it, each (its height, how much of the ice it holds): `sheetFrame` says why there are two. */
  part: v4(),
  /** (the layer's slot, whether a second sun is up, whether the moon lights it, how far round a place its cover is read: `SHEET_ROUND`, metres). */
  mx: v4(),
  /** Whether each of the layer's types is all ripples, and the share of the layer that is; the same of the veil's type. */
  ripple: v4(),
  stratus: v4(),
  /** (its wind, x and z, as the trace carries a layer's: metres a second of cloud space; the last two unread). */
  wind: v4(),
};

/** The sheet's place on the feed's records, as the caller writes them: the camera (x, y, z). */
export const SHEET_CAM = new Float64Array(3);
const FRAME = new Float32Array(SHEET_FRAME_FLOATS);
const RIPPLES = CLOUD_TYPES.indexOf('cirrocumulus');
const STRATUS = CLOUD_TYPES.indexOf('cirrostratus');
/** The sine of the sun's height under which the moon is worked at all: over it the moon's light is a millionth of the sun's. */
const MOON_FROM = 0.1;

/**
 * The frame's numbers from the packed stack, the drift (`CLOUD_FEED`'s), the layers' records and `SHEET_CAM`; `SHEET_NOW` says whether
 * there is a sheet to draw. Allocates nothing.
 *
 * Passing through: the ice a ray meets stands on one shell, but the cloud it stands for is `2 F` deep (`passFade` either side), and a ship
 * inside it has only some of it over its head and the rest under its feet. So there are two shells, the part of that depth over the eye
 * and the part under it, each at its own middle with its own share of the ice. Out of it one of them is the whole sheet at its own
 * height and the other is nothing; climbing through, the ice over the eye thins and comes near as the ice under it grows, and no plane is
 * ever met.
 */
export function sheetFrame(stack: Float32Array | null, count: number, drift: Float64Array | null, layers: readonly { seed: number; turn: number }[]): void {
  const N = SHEET_NOW;
  N.on = false;
  const slot = stack === null || SHEET_PICTURES.value === null ? -1 : sheetSlotOf(stack, count);
  N.slot = slot;
  if (stack === null || slot < 0 || slot >= layers.length) return;
  const o = slot * CLOUD_LAYER_VEC4 * 4;
  if (!(stack[o + STACK_COUNT] > 0 && stack[o + STACK_DENSITY] > 0)) return;
  N.on = true;
  const U = SHEET_U;
  const C = CIRRUS_NOW;
  for (let i = 0; i < LOOKS; i++) {
    const v = U.look[i];
    const k = i * 4;
    v.x = C[k];
    v.y = C[k + 1];
    v.z = k + 2 < C.length ? C[k + 2] : 0.5;
    v.w = k + 3 < C.length ? C[k + 3] : 0.5;
  }
  U.look[0].x = C[CIRRUS_AT.thickness] * stack[o + STACK_DENSITY];
  const L = layers[slot];
  const P = SHEET_PLACE;
  P[0] = SHEET_CAM[0];
  P[1] = SHEET_CAM[2];
  P[2] = drift === null ? 0 : drift[slot * 4];
  P[3] = drift === null ? 0 : drift[slot * 4 + 1];
  P[4] = L.seed;
  P[5] = L.turn;
  const size = C[CIRRUS_AT.size] > 1e-3 ? C[CIRRUS_AT.size] : 1e-3;
  P[6] = size;
  writeSheetFrame(FRAME, 0);
  for (let i = 0; i <= SHEET_COUNT; i++) {
    const v = U.frames[i];
    v.x = FRAME[i * 4];
    v.y = FRAME[i * 4 + 1];
    v.z = FRAME[i * 4 + 2];
    v.w = FRAME[i * 4 + 3];
  }
  // Heights over the air's datum, the eye's own the air's (`AIR.frame`), so the sheet's haze and its place on the sky are of one planet.
  const h = AIR.frame.heightKm * 1000;
  const H = h + (stack[o + STACK_BASE] - SHEET_CAM[1]);
  const F0 = C[CIRRUS_AT.passFade] * CLOUD_SCALE[0];
  const F = F0 > 1 ? F0 : 1;
  const at = U.at;
  at.x = h;
  at.y = H;
  at.z = F;
  at.w = stack[o + STACK_COVER];
  const lo = h > H - F ? h : H - F;
  const hi = h < H + F ? h : H + F;
  const part = U.part;
  const up = H + F - lo;
  const down = hi - (H - F);
  part.x = up > 0 ? lo + up * 0.5 : H;
  part.y = up > 0 ? up / (2 * F) : 0;
  part.z = down > 0 ? hi - down * 0.5 : H;
  part.w = down > 0 ? down / (2 * F) : 0;
  const s2 = AIR.frame.sun2Top;
  const m = AIR.frame.moonTop;
  U.mx.x = slot;
  U.mx.y = s2.r + s2.g + s2.b > 0 ? 1 : 0;
  U.mx.z = m.r + m.g + m.b > 0 && AIR.frame.sunDir.y < MOON_FROM ? 1 : 0;
  U.mx.w = SHEET_ROUND * CLOUD_SCALE[0];
  const t0 = stack[o + STACK_TYPE0];
  const t1 = stack[o + STACK_TYPE0 + 1];
  const t2 = stack[o + STACK_TYPE0 + 2];
  // (The shares at the level now, from the mix's cuts, s2.xy: one type alone is the whole of it.)
  const one = stack[o + STACK_COUNT] < 1.5;
  const a = one ? 1 : stack[o + STACK_CUT0];
  const b = one ? 0 : stack[o + STACK_CUT1] - a;
  const c = 1 - a - b;
  const r = U.ripple;
  r.x = t0 === RIPPLES ? 1 : 0;
  r.y = t1 === RIPPLES ? 1 : 0;
  r.z = t2 === RIPPLES ? 1 : 0;
  r.w = r.x * a + r.y * b + r.z * c;
  const q = U.stratus;
  q.x = t0 === STRATUS ? 1 : 0;
  q.y = t1 === STRATUS ? 1 : 0;
  q.z = t2 === STRATUS ? 1 : 0;
  q.w = q.x * a + q.y * b + q.z * c;
  U.wind.x = stack[o + STACK_WIND] * size;
  U.wind.y = stack[o + STACK_WIND + 1] * size;
}

// ---------------------------------------------------------------- the ice at a place, over operations

/** One picture's frame (`writeSheetFrame`). */
export interface SheetLie<N> {
  c: N;
  s: N;
  u: N;
  v: N;
}

/** How the pictures are read at a place: picture `k`'s stored value where `when` is over nought (else nought), and the patches' two sizes. */
export interface SheetAsk<N> {
  shape(k: number, when: N, u: N, v: N, lie: SheetLie<N>): N;
  patch(u: N, v: N, lie: SheetLie<N>): readonly [N, N];
}

/** The ice straight down at a place `rx`, `rz` metres from the camera, from the cover there and its types: the card's and the tests' one rule. */
export function sheetIceAt<N>(o: SheetOps<N>, look: SheetLook<N>, lies: readonly SheetLie<N>[], rx: N, rz: N, cover: N, ripple: N, stratus: N, ask: SheetAsk<N>): N {
  const uv: N[] = [rx, rz];
  const P = lies[SHEET_COUNT];
  sheetUvOf(o, rx, rz, P.c, P.s, P.u, P.v, uv);
  const [big, fine] = ask.patch(o.keep(uv[0]), o.keep(uv[1]), P);
  const plan: SheetPlan<N> = { weight: [], veil: cover, close: cover, fill: cover };
  sheetPlanOf(o, look, cover, o.keep(sheetPatchOf(o, big, fine)), ripple, stratus, plan);
  const depth: N[] = [];
  for (let k = 0; k < SHEET_COUNT; k++) {
    const q = lies[k];
    sheetUvOf(o, rx, rz, q.c, q.s, q.u, q.v, uv);
    // (The veil's own picture is its rents too, wherever the place is toward the veil.)
    const when = k === SHEET_COUNT - 1 ? o.max(plan.weight[k], plan.veil) : plan.weight[k];
    depth.push(o.keep(sheetDepthOfStored(o, ask.shape(k, when, o.keep(uv[0]), o.keep(uv[1]), q), o.k(SHEET_PEAK[k]))));
  }
  return o.keep(sheetIceOf(o, look, plan, depth));
}

// ---------------------------------------------------------------- the graphs' pieces

/** What a graph that draws the sheet is handed: the operations over nodes (the march's, `SHEET_NODE`) and the map's face. */
export interface SheetSource {
  o: SheetOps<Any>;
  face: CloudMapFace;
}

/** The sheet's uniforms and pictures as a graph's own nodes. */
interface Nodes {
  look: SheetLook<Any>;
  lies: SheetLie<Any>[];
  at: Any;
  part: Any;
  mx: Any;
  ripple: Any;
  stratus: Any;
  wind: Any;
  pic: Any;
}
const XYZW = ['x', 'y', 'z', 'w'] as const;
function nodesOf(): Nodes {
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const looks = SHEET_U.look.map(g);
  const look = Object.fromEntries(CIRRUS_KEYS.map((k, i) => [k, looks[i >> 2][XYZW[i & 3]]])) as unknown as SheetLook<Any>;
  const lies = SHEET_U.frames.map((f) => {
    const n = g(f);
    return { c: n.x, s: n.y, u: n.z, v: n.w };
  });
  return { look, lies, at: g(SHEET_U.at), part: g(SHEET_U.part), mx: g(SHEET_U.mx), ripple: g(SHEET_U.ripple), stratus: g(SHEET_U.stratus), wind: g(SHEET_U.wind), pic: liveTexture(SHEET_PICTURES, noIce()) };
}

const FAR_HALF = CLOUD_MAP_RINGS.far.span / 2;

/** The ice at a place (`rel`, metres from the camera) of the frame's sheet, the pictures read by `shape` and never finer than `foot` metres. */
function iceNode(s: SheetSource, n: Nodes, rel: Any, foot: Any, shape: SheetAsk<Any>['shape']): Any {
  const { o, face } = s;
  const ice = float(0).toVar();
  // The weather's cover round the place and which of the layer's types stand in it, both off the map's far ring, eased into the layer's means past it.
  const slot = int(n.mx.x);
  const round = sheetCoverRoundOf(o, n.mx.w, (x, z) => face.farTap(slot, rel.add(vec3(x, 0, z)), 2).x);
  const dist = max(abs(rel.x), abs(rel.z)).toVar();
  const cover = float(sheetCoverOf(o, round, n.at.w, dist, float(FAR_HALF))).toVar();
  If(cover.greaterThan(1e-4), () => {
    const w = vec3(face.weights(slot, face.farTap(slot, rel, 0).y)).toVar();
    const ripple = o.keep(sheetCoverOf(o, dot(w, n.ripple.xyz), n.ripple.w, dist, float(FAR_HALF)));
    const stratus = o.keep(sheetCoverOf(o, dot(w, n.stratus.xyz), n.stratus.w, dist, float(FAR_HALF)));
    const patch: SheetAsk<Any>['patch'] = (u, v, lie) => {
      const lod = levelOf(foot, lie).toVar();
      const at = (least: number): Any => float(n.pic.sample(vec2(u, v)).depth(int(SHEET_PATCH.picture)).level(max(lod, least)).x).toVar();
      return [at(SHEET_PATCH.big), at(SHEET_PATCH.fine)];
    };
    ice.assign(sheetIceAt(o, n.look, n.lies, rel.x, rel.z, cover, ripple, stratus, { shape, patch }));
  });
  return ice;
}

/** The size (halvings) at which `foot` metres of the sky is one texel of a picture lying so. */
function levelOf(foot: Any, lie: SheetLie<Any>): Any {
  return log2(max(foot.mul(sqrt(lie.c.mul(lie.c).add(lie.s.mul(lie.s)))).mul(HIGH_SIZE), 1));
}

/** A picture read at the one size `foot` metres asks for, where it is asked for at all. */
function plainShape(n: Nodes, foot: Any): SheetAsk<Any>['shape'] {
  return (k, when, u, v, lie) => {
    const x = float(0).toVar();
    If(float(when).greaterThan(0), () => {
      x.assign(n.pic.sample(vec2(u, v)).depth(int(k)).level(levelOf(foot, lie)).x);
    });
    return x;
  };
}

/** Where a ray from the eye along `dir` meets the sheet. */
interface Met {
  /** How much of the ice stands there, nought where it is not met. */
  share: Any;
  t: Any;
  sinE: Any;
  /** Its height over the datum. */
  H: Any;
  /** 1 where the eye stands over it, else 0. */
  over: Any;
}
/** The part of the sheet under the eye where the ray comes down on it, else the part over it (`sheetFrame`), unless the ray meets the planet first. */
function metOf(o: SheetOps<Any>, n: Nodes, dir: Any): Met {
  const h = n.at.x;
  const D = sheetHitOf(o, h, dir.y, n.part.z, { met: null, t: null, sinE: null } as Any);
  const U = sheetHitOf(o, h, dir.y, n.part.x, { met: null, t: null, sinE: null } as Any);
  const under = D.met.greaterThan(0.5).and(n.part.w.greaterThan(0)).and(h.greaterThan(n.part.z)).toVar();
  const b = h.add(SHEET_PLANET).mul(dir.y);
  const ground = dir.y.lessThan(0).and(b.mul(b).greaterThan(h.mul(h.add(2 * SHEET_PLANET))));
  return {
    share: select(under, n.part.w, select(ground.or(U.met.lessThan(0.5)), float(0), n.part.y)).toVar(),
    t: select(under, D.t, U.t).toVar(),
    sinE: select(under, D.sinE, U.sinE).toVar(),
    H: select(under, n.part.z, n.part.x).toVar(),
    over: select(under, float(1), float(0)).toVar(),
  };
}

/** What the composite's graph hands the sheet: its own view and pixel, how far the solid thing there stands (metres, past any reach where none), the frame's light. */
export interface SheetView {
  ndc: Any;
  p1: Any;
  turn: Any;
  solid: Any;
  /** The clouds' light way, the sun's neutral share and the moon's raise, the share of the air in front, the sky's least and its taking by the ice over it. */
  light: Any;
  neutral: Any;
  moonLight: Any;
  airFront: Any;
  /** What the program is built for of that air (`airTerms`). */
  air: AirAsk;
  skyLeast: Any;
  skyAbove: Any;
  /** The frame's light values as a graph reads them (`cloudMarch.ts`' `LIGHT_VALUES`). */
  values: Any;
}

/** What the sheet gives a pixel. */
export interface SheetOver {
  /** The share of what lies behind that it hides. */
  hides: Any;
  /** Its light and the air's before it, in the stored picture's units. */
  light: Any;
  /** Its distance (metres), and how far along the ray it stands either side of that. */
  dist: Any;
  soft: Any;
}

/**
 * The composite's: the sheet at a pixel, at the screen's own size. Every read of a picture is given its size (by its two steps on the
 * sheet, `sheetFootprintOf`, or a level), never taken from the neighbouring pixels, so all of it stands inside the branches that ask for
 * it and a pixel with no ice pays for the map's reads alone.
 */
export function sheetOver(s: SheetSource, v: SheetView): SheetOver {
  const tables = AIR.tables!;
  const { o } = s;
  const n = nodesOf();
  const a = tables.nodes;
  const dir = normalize(v.turn.mul(vec3(v.ndc.x.mul(v.p1.x), v.ndc.y.mul(v.p1.y), -1))).toVar('swgSheetDir');
  const met = metOf(o, n, dir);
  const hides = float(0).toVar('swgSheetHides');
  const light = vec3(0).toVar('swgSheetLight');
  const slant = o.keep(sheetSlantOf(o, met.sinE));
  If(met.share.greaterThan(0).and(met.t.lessThan(v.solid)), () => {
    const rel = dir.mul(met.t).toVar('swgSheetRel');
    const pixel = v.p1.y.mul(2).div(v.p1.w).toVar('swgSheetPixel');
    const f = sheetFootprintOf(o, met.t, met.sinE, pixel, dir.x, dir.z, [] as Any[]).map((x: Any) => float(x).toVar());
    const ice = iceNode(s, n, rel, met.t.mul(pixel), (k, when, u, w, q) => {
      const x = float(0).toVar();
      If(float(when).greaterThan(0), () => {
        const along = vec2(f[0].mul(q.c).sub(f[1].mul(q.s)), f[0].mul(q.s).add(f[1].mul(q.c)));
        const across = vec2(f[2].mul(q.c).sub(f[3].mul(q.s)), f[2].mul(q.s).add(f[3].mul(q.c)));
        x.assign(n.pic.sample(vec2(u, w)).depth(int(k)).grad(along, across).x);
      });
      return x;
    })
      .mul(met.share)
      .toVar('swgSheetIce');
    If(ice.greaterThan(1e-5), () => {
      const km = met.H.mul(0.001).toVar('swgSheetKm');
      // One body's light: its own height there, its light through the air down to the sheet, the sheet's share of it to the eye.
      const by = (to: Any, top: Any): { body: Any; sky: Any } => {
        const along = dot(dir, to).toVar();
        const up = o.keep(sheetSunOf(o, n.at.x, met.H, met.t, to.y, along));
        const r = sheetLightOf(o, n.look, ice, slant, up, o.keep(sheetSideOf(o, n.at.x, met.H, up)), along, v.skyLeast, v.skyAbove, { sun: null, sky: null } as Any);
        return { body: top.mul(vec3(tables.transmittanceAt(km, up))).mul(r.sun), sky: r.sky };
      };
      const first = by(a.sunDir, a.sunTop);
      hides.assign(sheetVeilsBehind(o, n.look, ice, slant, met.over));
      const suns = vec3(first.body).toVar('swgSheetSuns');
      const moon = vec3(0).toVar('swgSheetMoon');
      If(n.mx.y.greaterThan(0.5), () => {
        suns.addAssign(by(a.sun2Dir, a.sun2Top).body);
      });
      If(n.mx.z.greaterThan(0.5), () => {
        moon.assign(by(a.moonDir, a.moonTop).body);
      });
      // The colours the clouds' own choice: the suns toward a white of their own brightness by day, the moon raised.
      const lit = mix(suns, vec3(dot(suns, vec3(0.2126, 0.7152, 0.0722))), v.neutral).add(moon.mul(v.moonLight));
      // The sky's light as the clouds take it at a cloud's top, by how much of it is left at this height.
      const lv0 = vec4(v.values.element(int(0))).toVar('swgSheetLv');
      const sky = lv0.xyz.add(vec4(v.values.element(int(1))).xyz);
      const ms = dot(vec3(tables.multiScatterAt(km, normalize(v.light.xyz).y)), vec3(1 / 3));
      const own = lit.add(sky.mul(ambientShareOf(o, ms, lv0.w, float(1), float(1))).mul(first.sky));
      // The air before it, by the rule the clouds and the land are hazed by.
      const air = airTerms(tables, v.ndc, max(met.t, 1), v.p1, v.turn, 'Sheet', v.air);
      light.assign(own.mul(mix(vec3(1), air.t, v.airFront)).add(air.l.mul(hides).mul(v.airFront)).mul(storedOf()));
    });
  });
  return { hides, light, dist: met.t, soft: n.at.z.mul(slant) };
}

/**
 * What the sheet hides along `dir` before a solid thing `solid` metres off, read at smaller sizes: `angle` (radians) is how wide the look is
 * (a pixel's, or the sun's disc). Its distance and wind beside it.
 */
export function sheetHides(s: SheetSource, way: Any, angle: Any, solid: Any): { hides: Any; dist: Any; wind: Any } {
  const { o } = s;
  const n = nodesOf();
  const dir = vec3(way).toVar('swgSheetDir');
  const met = metOf(o, n, dir);
  const hides = float(0).toVar('swgSheetHides');
  If(met.share.greaterThan(0).and(met.t.lessThan(solid)), () => {
    const slant = o.keep(sheetSlantOf(o, met.sinE));
    const foot = met.t.mul(angle).toVar();
    const ice = iceNode(s, n, dir.mul(met.t).toVar(), foot, plainShape(n, foot.mul(sqrt(slant)).toVar())).mul(met.share);
    hides.assign(sheetVeilsBehind(o, n.look, ice, slant, met.over));
  });
  return { hides, dist: met.t, wind: n.wind.xy };
}

/**
 * The light bake's: the depth of ice that takes light from a place (`rel`, metres from the camera, up as well as across; `sheetBeamOf`), nought
 * over the sheet; `foot` the bake's cell, metres. The caller takes its e to the minus, at the strength each of its channels has.
 */
export function sheetShadeAt(s: SheetSource, rel: Any, light: Any, foot: Any): Any {
  const { o } = s;
  const n = nodesOf();
  const depth = float(0).toVar('swgSheetBeam');
  const h = n.at.x.add(rel.y).toVar();
  If(h.lessThan(n.at.y), () => {
    const hit = sheetHitOf(o, h, light.y, n.at.y, { met: null, t: null, sinE: null } as Any);
    const ice = iceNode(s, n, rel.add(light.mul(hit.t)).toVar(), foot, plainShape(n, foot));
    depth.assign(sheetBeamOf(o, n.look, ice, hit.sinE));
  });
  return depth;
}

/** How far a thing `t` metres off stands before one `at` metres off, softened over `soft` either side: 1 wholly before it. */
export function sheetBefore(t: Any, at: Any, soft: Any): Any {
  return smoothstep(soft.negate(), soft, at.sub(t));
}

/** What `__debug.clouds()` says of the sheet; `drawn` whether the last frame drew clouds at all (between worlds and in space none does, and the numbers stand as they were). */
export function sheetReport(drawn: boolean): Record<string, unknown> {
  const U = SHEET_U;
  return { on: drawn && SHEET_NOW.on, slot: SHEET_NOW.slot, eye: +U.at.x.toFixed(1), height: +U.at.y.toFixed(1), over: +U.part.y.toFixed(3), under: +U.part.w.toFixed(3), pictures: { ...SHEET_LOAD } };
}
