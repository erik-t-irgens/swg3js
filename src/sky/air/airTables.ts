// The air's four tables on the card (the GPU port's pass 2, wave 1, the design's 2.1 and 2.2), in three's shading
// language: the transmittance (256 by 64) and the multiple scattering (32 by 32), drawn again only when the record moves;
// the sky view (192 by 108) and the haze volume (its size by quality, `airApi.ts`' `HAZE_SIZES`, out to 24 km, on compute),
// every frame. The readers the drawers build their graphs with (`airApi.ts`'s `AirTables`) sample them.
//
// The sums are the twin's (`airTwin.ts`) at the card's sizes and step counts: Hillaire's 2020 sky, its transmittance in
// Bruneton's 2017 mapping, as the MIT ports the design names carry it (pmndrs/sky, Dennis Smolek; webgpu-sky-atmosphere,
// Lukas Herzberger: CREDITS.md), written here from the method.
//
// WebGPU only: nothing here is loaded on the WebGL path (the world imports this module only with the switch at WebGPU).
// Every number a frame writes goes into a vector or a matrix a uniform node holds by reference (the volumetrics'
// lesson: a double written into a uniform's `value` is a number made each write), and nothing is made per frame.
import * as THREE from 'three';
import { NodeMaterial, Storage3DTexture, StorageTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { chainMaterial, chainMesh } from '../../core/gpu/gpuChain.ts';
import { FX_CAMERA } from '../../core/fx/pass.ts';
import { AIR, AIR_SIZES, AIR_UNITS, HAZE_PASS, HAZE_REACH_M, HAZE_SIZES, HAZE_SUB, HAZE_TIER, type AirNode, type AirNodes, type AirTables, type HazeTier } from './airApi.ts';
import { DIFFUSIVITY, GLOW_PHASE, SMOKE_STEPS } from '../look/airProfile.js';
import { AIR_FIELD_COUNT, F, HAZE_RAYS, KOSCHMIEDER, copyRecord, newAirRecord, recordMoved, recordWords, type AirRecord } from './airParams.ts';
import { MURK_STORE, MurkHeld, murkOnCard } from './murkNodes.ts';
// The light shafts near you, which are this volume's near slices, and how its cells are read back.
import { LAW_NUM, SHAFTS, SHAFTS_NOW, SHAFT_EDGE, SHAFT_FROM_M, SHAFT_LOOKS, SHAFT_ROUND, SHAFT_SIGHT_KM, SHAFT_SUN, SHAFT_WIDE, farSliceEnd, lawNodes, nearSliceEnd, shaftsCounted, shaftsReport } from './airShafts.ts';
import { halfPicture } from './airPictures.ts';
import { foldedCubic } from './hazeRead.ts';
// What the cells are too coarse for: the thin rays between leaves and the long ones of the hills, worked along lines round the sun.
import { FAN } from './thinRays.ts';
import { ThinFan, fanCompute, sentWriter, thinReader } from './thinFan.ts';
import { LongFan, longCompute, longReader } from './longFan.ts';
// (the sky round, maker L, F) an eclipse's shadow at each sample of the air (`skyShade.ts`' card record, `gpu`)
import { SKY_MOTION } from '../system/skyMotion.ts';
import { SHADE_AIR } from '../system/skyShade.ts';
// How much of the sun reaches a sample of the haze (`sunReach`, the one answer everything lit takes), the camera it is asked from, and
// the two lights it answers about: the one the clouds are baked under and the one the land's shade is walked for.
import { SUN_CAM, SUN_U } from '../clouds/cloudSun.ts';
import { SHUT } from '../clouds/cloudSaving.ts';
// How far the wind has carried the clouds, which the patches of the places' murk go by.
import { CLOUD_FEED } from '../clouds/cloudTune.ts';
import { LAND_U, SLOPE_LEAST, SUN_WIDE } from '../../world/landShadow/landRules.ts';
import { cloudAlone, sunReach } from '../../core/gpu/sunReach.ts';
import type { LandShadowCard, LandWords } from '../../core/gpu/landShadowGpu.ts';
import { HeldNodes, rebindTextures, type RebindWords } from '../../core/gpu/swapTexture.ts';
import { GPU } from '../../core/gpuSwitch.ts';
import { COMPUTE_MARKS, markComputes } from '../../core/gpu/bindingCensus.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Loop, abs, acos, asin, atan, clamp, cos, exp, float, floor, fract, instanceIndex, int, ivec2, ivec3, length, log, max, min, mix, normalize, renderGroup, select, sin, smoothstep, sqrt, storageTexture, storageTexture3D, texture, texture3D, texture3DLoad, textureLoad, textureSize, uint, uniform, uv, vec2, vec3, vec4 } = TSL as Any;

/** The card's step counts (the twin's are `TWIN_STEPS`). */
export const TABLE_STEPS = {
  /** Along a ray to the top of the air, a transmittance texel. */
  transmittance: 40,
  /** The multiple scattering's sphere of directions, and the steps along each. */
  msDirs: 64,
  ms: 20,
  /** Along a view ray, a sky-view texel. */
  skyView: 30,
} as const;

/**
 * The sky and light fix round (maker L; the owner's "at night I can see steps to the haze"): the sky view's and the haze
 * volume's light are stored times this in their half floats and read back times its inverse. A moonlit sky is about 1e-7 in
 * the scene's units, under a half float's smallest normal (6.1e-5), where only its subnormals' steps of 2^-24 remain: read back
 * at Tatooine's night the sky view held eight values in all (nought and seven steps of 6e-8), and the eye's 2^16 made each a
 * band several levels apart on the screen. Times 2^10 the same night stands at 6e-5 to 4e-4 with ten bits of its own; the
 * brightest the day reaches (the sky by a dusk sun through a 5 km haze at the glow's highest dial, about 50 in the twin) stands
 * at 51,200, under the half float's 65,504, and every store is held to `AIR_STORE_MOST` besides. Not a dial: a store's
 * precision, which nothing of the picture asks to move. The least the store ever is (`storeInto`).
 */
export const AIR_STORE = 1024;
export const AIR_STORE_MOST = 65000;

/**
 * Pass 2, wave 4b (maker B), the same mend made beside the fix round's and merged with it: on a night so dark that the light
 * on a level surface (`AIR.frame.level`, the scene's units) times `AIR_STORE` stays under `STORE_FIXED.top`, the store rises
 * to the power of two that brings that light back up to `top`, at most 2^`most`; by day, into the dusk and on a moonlit night
 * it is `AIR_STORE` (`storeInto`). A power of two either way, so a value in a half float's normal range keeps its very bits
 * stored and read back (by day nothing moves by a bit under `AIR_STORE_MOST`); only the night's, which sat in its subnormals,
 * gains. Not a dial: precision, not look. Allocates nothing.
 */
export const STORE_FIXED = { top: 0.05, most: 20 } as const;
/** RGBA texels read back as stored (`x · store` in rgb) put back in the scene's units, in place; the alpha (a share) as it is. */
export function unstore(rgba: Float32Array, store: number): Float32Array {
  if (store !== 1) for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] /= store;
    rgba[i + 1] /= store;
    rgba[i + 2] /= store;
  }
  return rgba;
}
export function storeInto(f: { level: number }, out: { x: number }): void {
  // Read off the frame's record and written into the uniform's own field: no number crosses a call (a frame makes none).
  const lv = f.level > 1e-30 ? f.level : 1e-30;
  const k = lv >= STORE_FIXED.top ? 0 : Math.floor(Math.log2(STORE_FIXED.top / lv));
  const p = 2 ** (k > STORE_FIXED.most ? STORE_FIXED.most : k);
  out.x = p > AIR_STORE ? p : AIR_STORE;
}

/** The record's changes smaller than this share of a number draw nothing again (the slow tables). */
export const REBUILD_SHARE = 1e-4;

/** The shafts' laws on the card. */
const LAW = lawNodes(TSL);

/**
 * The haze's pictures at `w` columns, `h` rows and `d` slices: the volume every drawer reads; its cells, twice as deep (each one's own light
 * in the first half, with the murk's thickness there beside it, and in the second how far that light stands under the clear air's alone, with
 * how much of the first sun came through beside that); and the flat one, the same for each whole column, with what the murk along it lets
 * through. The cells (`cw`, `ch`, `cd`) are the volume's own size but where the light shafts stand (`airShafts.ts`), whose volume is laid
 * finer; then `n` of its slices are the shafts', and the last picture is how much of the sun the maps let through to each of their cells.
 * `pages` is how many times deep the cells are: a third time where a second sun has long rays, for how much of that sun came through.
 */
function newHaze(w: number, h: number, d: number, cw = w, ch = h, cd = d, n = 0, pages = 2): { volume: Storage3DTexture; cells: Storage3DTexture; flat: StorageTexture; shade: Storage3DTexture } {
  return {
    volume: halfPicture(new Storage3DTexture(w, h, d), 'air-haze'),
    cells: halfPicture(new Storage3DTexture(cw, ch, cd * pages), 'air-haze-cells'),
    flat: halfPicture(new StorageTexture(w, h), 'air-haze-flat'),
    shade: halfPicture(n > 0 ? new Storage3DTexture(w, h, n) : new Storage3DTexture(1, 1, 1), 'air-shaft-shade'),
  };
}

/** How near two ways must be to be one body's (the cosine between them, 1.8 degrees): the sun or the moon that the shade is thrown by. */
const LIGHT_SAME = 0.9995;
/** No sun's maps. */
const NO_LIGHTS: never[] = [];

/** Where the first of `slices` slices laid by the square of their place ends, metres. */
const firstEndM = (slices: number): number => (HAZE_REACH_M * 0.25) / (slices * slices);

const PI = Math.PI;
const GOLDEN = PI * (3 - Math.sqrt(5));

/**
 * The air's tables, made once a session on WebGPU (`makeAirTables`): its uniform objects (written in place), the three
 * targets it draws into and the haze's three pictures its computes write, its graphs, and the record it last drew the slow
 * tables from.
 */
class Tables implements AirTables {
  readonly transmittance: THREE.Texture;
  readonly multiScatter: THREE.Texture;
  readonly skyView: THREE.Texture;
  /** The haze volume standing now (another quality tier makes it again, `swapVolumes`). */
  haze: THREE.Texture;
  readonly nodes: AirNodes;
  ready = false;
  /** The record the slow tables were last drawn from, and how often and why. */
  private readonly built: AirRecord = newAirRecord();
  private builtOnce = false;
  rebuilds = 0;
  lastRebuildFrame = -1;
  lastRebuildWhy = 'not yet';
  frames = 0;

  // The uniforms' own objects, written in place.
  private readonly u0 = new THREE.Vector4(); // bottom, top, rayleigh height, mie height
  private readonly u1 = new THREE.Vector4(); // rayleigh r, g, b, mie scattering
  private readonly u2 = new THREE.Vector4(); // ozone r, g, b, mie absorption
  private readonly u3 = new THREE.Vector4(); // ozone centre, ozone half width, mie g, sun radius
  private readonly u4 = new THREE.Vector4(); // ground r, g, b, 0
  /** Pass 2, wave 4a: the haze's colour, each channel's share of the Mie scattering (1, 1, 1 a grey haze). */
  private readonly u5 = new THREE.Vector3(1, 1, 1);
  /**
   * Pass 2, wave 6: the smoke and ash: its extinction at its peak (rgb, per km) and its middle (km); its scattering at its
   * peak and its half depth; the glow from below in the scene's units (rgb) and its phase's g. Nought but the shape with none,
   * where every term it adds is a nought added (the tables the base's to the bit).
   */
  private readonly u6 = new THREE.Vector4(0, 0, 0, 2);
  private readonly u7 = new THREE.Vector4(0, 0, 0, 1.5);
  private readonly u8 = new THREE.Vector4(0, 0, 0, 0.7);
  /** heightKm, overcast, the sun's azimuth as (cx, cz). */
  private readonly uView = new THREE.Vector4(0.5, 0, 1, 0);
  private readonly uSun = new THREE.Vector3(0, 1, 0);
  private readonly uSun2 = new THREE.Vector3(0, 1, 0);
  private readonly uMoon = new THREE.Vector3(0, -1, 0);
  private readonly uSunTop = new THREE.Vector3(1, 1, 1);
  private readonly uSun2Top = new THREE.Vector3(0, 0, 0);
  private readonly uMoonTop = new THREE.Vector3(0, 0, 0);
  // (the sky round's fixer) the star's light on the moons and planets in the sky, and the occluder's ring (its middle and inner
  // radius; its light and outer)
  private readonly uBodyTop = new THREE.Vector3(1, 1, 1);
  private readonly uRingDir = new THREE.Vector4(0, 1, 0, 0.5);
  private readonly uRingTop = new THREE.Vector4(0, 0, 0, 0.5);
  private readonly uGain = new THREE.Vector3(1, 1, 1);
  private readonly uSunRadius = new THREE.Vector2(0.0047, 0);
  /**
   * (The sky round, maker L, F) the stars' light the two marches take at each sample: the frame's own (`sunTop`, `sun2Top`) but
   * under an applied system's shade the full light (`skyShade.ts`' `SHADE_AIR`), which each sample's own shadow then dims.
   */
  private readonly uSunAir = new THREE.Vector3(1, 1, 1);
  private readonly uSun2Air = new THREE.Vector3(0, 0, 0);
  /** (The sky round, maker L, F) an eclipse's shadow at each sample: `skyShade.ts`' card record, seven vectors (off: nought). */
  private readonly uShade = [new THREE.Vector4(0.5, 0.5, 0.5, 0.5), new THREE.Vector4(0.5, 0.5, 0.5, 0.5), new THREE.Vector4(0.5, 0.5, 0.5, 0.5), new THREE.Vector4(0.5, 0.5, 0.5, 0.5), new THREE.Vector4(0.5, 0.5, 0.5, 0.5), new THREE.Vector4(0.5, 0.5, 0.5, 0.5), new THREE.Vector4(0.5, 0.5, 0.5, 0.5)];
  /**
   * Pass 2, wave 4b (maker B) and the fix round, merged: the factor the sky view and the haze's light are stored at (x; y is
   * whether a haze pass stands to take the shade off the sky, 1 or 0, `HAZE_PASS`), a power of two, `AIR_STORE` by day and on a moonlit night, more on a darker one (`storeInto`): a moonlit night's
   * sky in the scene's units is about 1e-7, under a half float's smallest normal (6e-5), so the night's sky view held two bits
   * and the sky round the moon drew as stepped rings (the measure of pass 2, wave 3); stored times 2^k it keeps its ten, and
   * every reader divides it back out, so by day nothing moves by a bit.
   */
  private readonly uStore = new THREE.Vector2(AIR_STORE, 0);
  /** The factor the haze's volume was last filled at (`uStore.x`); nought before the first filling. */
  private hazeStore = 0;
  /**
   * The haze's camera off the one the shade is asked from (metres), and its world height. The clouds' shade and the land's are both laid,
   * before anything is drawn, for the camera of this frame's sun (`SUN_CAM`), clouds drawn or not, so this is nought but where another
   * camera is drawn.
   */
  private readonly uSunCam = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /**
   * The shade in the air: how strongly it shows (`HAZE_RAYS`); a cell's width and its height a metre off (a cell's place on the screen
   * times the distance); and how much of the land's shade a second sun's light takes.
   */
  private readonly uRays = new THREE.Vector4(1.5, 0.5, 0.5, 0.5);
  /** How much of the land's shade the first sun's light takes and the moon's, then the same two of the clouds' (`tellWhose`). */
  private readonly uWhose = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** The frame camera's turn alone (no place: nothing measured from the world's middle reaches the card), and its projection's inverse. */
  private readonly camTurn = new THREE.Matrix4();
  private readonly projInv = new THREE.Matrix4();
  /**
   * The haze volume's columns, rows and slices (numbers, so another size builds no program), and the camera's own height over the datum
   * in km (`AIR.frame.trueHeightKm`: below the datum too, never held).
   */
  private readonly uHaze = new THREE.Vector4(1.5, 1.5, 1.5, 0.5);
  /** The volume's own columns, rows and slices, the cells' or the shafts' finer ones, and where its first slice ends (metres). */
  private readonly uVolume = new THREE.Vector4(1.5, 1.5, 1.5, 0.5);
  /**
   * How the volume is laid where the light shafts stand (`airShafts.ts`): its near slices and its far ones, where the first end and the
   * others begin (metres), and the logarithm of that over the first slice's end. No near slices, it is laid as the cells are.
   */
  private readonly uNear = new THREE.Vector4(0, 0.5, 320.5, 6.5);
  /** The shafts' columns and rows, and one cell's width and height a metre off. */
  private readonly uNearCell = new THREE.Vector4(1.5, 1.5, 0.5, 0.5);
  /**
   * The haze whose light the lit air is given besides where shade stands about, a km; how much of the maps' shade the first sun's light
   * takes; the looks a cell takes at them; and which way their depth runs (1 nearer is more, -1 nearer is less).
   */
  private readonly uNearLight = new THREE.Vector4(0.5, 0.5, 16.5, 0.5);
  /** Each map's sampling matrix, from a place off the camera. */
  private readonly uNearMaps = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
  /** Where the two finer maps begin toward the sun, each as a depth in the widest: what stands before that they never drew. And `HAZE_RAYS.far`. */
  private readonly uNearFrom = new THREE.Vector3(1.5, 1.5, 0.5);
  /** The two grids of the shade round about (`SHAFT_ROUND`): each one's middle off the camera (metres) and its cell's edge. */
  private readonly uRound = SHAFT_ROUND.cells.map((edge) => new THREE.Vector4(0.5, 0.5, 0.5, edge));
  /** The whole cells of the world each of them stands at, metres; which of their four halves is worked next; and whether what they hold still stands. */
  private readonly roundAt = new Float64Array(6);
  private roundTurn = 0;
  private roundHolds = false;
  /**
   * How many times deep the cells are (`newHaze`), in x: 2, or 3 where a second sun has long rays; in y the first layer of the two grids that is
   * worked this frame.
   */
  private readonly uPages = new THREE.Vector2(2, 0.5);
  /** The thin rays and the long ones (`thinRays.ts`, `longRays.ts`): their pictures, a texel each while they do not stand, and their frame's numbers. */
  readonly thin = new ThinFan(this.uStore);
  readonly long = new LongFan(this.uStore);
  /** The murk of the world's places, the haze's own light alone reads it (`murkNodes.ts`). */
  private readonly murk = new MurkHeld();
  /** The quality tier the volume stands at (`HAZE_SIZES`). */
  private hazeTier: HazeTier = HAZE_TIER.name;
  private readonly zero = new THREE.Vector3(0, 0, 0);
  private readonly one = new THREE.Vector3(1, 1, 1);

  private readonly tTarget: THREE.RenderTarget;
  private readonly msTarget: THREE.RenderTarget;
  private readonly svTarget: THREE.RenderTarget;
  private volume: Storage3DTexture;
  /** Each cell's own light and how far it stands under the clear air's (`newHaze`): written and read inside the haze's two computes alone. */
  private cells: Storage3DTexture;
  /** The flat picture: what the sky's light has too much along each column, and what the murk there lets through (`skyShade`'s). */
  private flat: StorageTexture;
  /**
   * Every node made over the haze volume (the compute's store, each reader's from `hazeAt`, the probe's), held weakly: a volume
   * made again at another size is handed to each (`swapVolumes`), so a program built over the old one reads the new one. The refs
   * of nodes gone are swept as nodes are added (`HeldNodes`), so the set never grows with the builds of a session.
   */
  private readonly volumeNodes = new HeldNodes();
  /** The nodes over the cells, and those over the flat picture, handed a new one the same way. */
  private readonly cellNodes = new HeldNodes();
  private readonly flatNodes = new HeldNodes();
  /** How much of the sun the maps let through to each of the shafts' cells, a picture of one texel while none stand; and the nodes over it. */
  private shade: Storage3DTexture;
  private readonly shadeNodes = new HeldNodes();
  /** The two grids of the shade round about, one over the other: what each cell saw itself, and that laid over its neighbours. */
  private readonly looks = halfPicture(new Storage3DTexture(SHAFT_ROUND.across, SHAFT_ROUND.high, SHAFT_ROUND.across * 2), 'air-shaft-looks');
  private readonly round = halfPicture(new Storage3DTexture(SHAFT_ROUND.across, SHAFT_ROUND.high, SHAFT_ROUND.across * 2), 'air-shaft-round');
  /**
   * The sun's three maps' depths as the shafts' computes read them, and the nodes over each. Until a sun has drawn its own, three empty
   * ones stand in their place: so the computes are made with the tables, behind the loading screen, whatever sun comes or goes after.
   * Three of them, for one picture read in three places is bound once, and a program made so would read the first map for all. Each
   * belongs to a target of its own, as the sun's do: a depth picture that belongs to none is taken for one of as many samples as the
   * screen has, and a program made for that refuses the maps.
   */
  private readonly noMaps = [0, 1, 2].map(() => new THREE.RenderTarget(1, 1, { samples: 0, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) }).depthTexture!);
  private readonly maps: Any[] = [...this.noMaps];
  private readonly mapNodes = [new HeldNodes(), new HeldNodes(), new HeldNodes()];
  /** What the last remaking of the volumes did (`swapVolumes`), for the console; null until the quality moved. */
  private lastSwap: { frame: number; size: [number, number, number]; rebound: RebindWords | null } | null = null;
  readonly tMesh: THREE.Mesh;
  readonly msMesh: THREE.Mesh;
  readonly svMesh: THREE.Mesh;
  /** The haze's two computes: each cell's own light, a thread a cell, then the sum along each column, a thread a column. */
  readonly hazeLight: Any;
  readonly hazeSum: Any;
  /** Both in their order, for one dispatch a frame (a kept list: three keeps its records of a dispatch by the list). */
  private readonly hazeNodes: Any[];
  /**
   * The light shafts' computes (`airShafts.ts`): how much of the sun gets to each near cell, what the grids of the shade round about see and
   * its laying over their neighbours, and the sum down each column with the near slices in it, which stands in for `hazeSum`.
   */
  readonly shaftShade: Any;
  readonly shaftLooks: Any;
  readonly shaftRound: Any;
  readonly shaftSum: Any;
  /** What a frame dispatches with them, and with no sun to throw a shade: the volume laid the same, and no map asked. */
  private readonly shaftNodes: Any[];
  private readonly quietNodes: Any[];
  /** The thin rays' compute, and the first list with it at its end. */
  readonly thinFan: Any;
  private readonly thinNodes: Any[];
  /**
   * The long rays' compute over the heights of the land it was made for, none before a land has stood, and whether its program is built: it is
   * never sent before, when it would throw in the frame. Then the three lists with it at their end.
   */
  private longFan: Any = null;
  private longWords: LandWords | null = null;
  private longBuilt = false;
  private longBuilding: Promise<void> = Promise.resolve();
  private readonly makeLong: (words: LandWords) => Any;
  private quietLong: Any[] = [];
  private shaftLong: Any[] = [];
  private thinLong: Any[] = [];
  /** The list the last frame dispatched. */
  private lastNodes: Any[];
  private readonly renderer: Any;
  /** The record the tables are made from: the twin's blended one, read by reference. */
  private record: AirRecord;

  constructor(renderer: Any, record: AirRecord) {
    this.renderer = renderer;
    this.record = record;
    const half = (w: number, h: number): THREE.RenderTarget => {
      const t = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false });
      t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
      t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
      t.texture.generateMipmaps = false;
      return t;
    };
    this.tTarget = half(AIR_SIZES.transmittance.width, AIR_SIZES.transmittance.height);
    this.msTarget = half(AIR_SIZES.multiScatter.width, AIR_SIZES.multiScatter.height);
    this.svTarget = half(AIR_SIZES.skyView.width, AIR_SIZES.skyView.height);
    this.tTarget.texture.name = 'air-transmittance';
    this.msTarget.texture.name = 'air-multi-scattering';
    this.svTarget.texture.name = 'air-sky-view';
    const size = HAZE_SIZES[this.hazeTier];
    this.uHaze.set(size.width, size.height, size.depth, 0.5);
    this.uVolume.set(size.width, size.height, size.depth, firstEndM(size.depth));
    const { volume: vol, cells, flat, shade } = newHaze(size.width, size.height, size.depth);
    this.volume = vol;
    this.cells = cells;
    this.flat = flat;
    this.shade = shade;
    this.transmittance = this.tTarget.texture;
    this.multiScatter = this.msTarget.texture;
    this.skyView = this.svTarget.texture;
    this.haze = vol;

    const g = makeGraphs(this);
    this.nodes = g.nodes;
    this.tMesh = chainMesh(g.transmittance);
    this.msMesh = chainMesh(g.multiScatter);
    this.svMesh = chainMesh(g.skyView);
    this.hazeLight = g.hazeLight;
    this.hazeSum = g.hazeSum;
    this.hazeNodes = [g.hazeLight, g.hazeSum];
    this.shaftShade = g.shafts.shade;
    this.shaftLooks = g.shafts.looks;
    this.shaftRound = g.shafts.round;
    this.shaftSum = g.shafts.sum;
    this.shaftNodes = [g.hazeLight, g.shafts.shade, g.shafts.looks, g.shafts.round, g.shafts.sum];
    this.quietNodes = [g.hazeLight, g.shafts.sum];
    this.thinFan = g.thin;
    this.thinNodes = [...this.shaftNodes, g.thin];
    this.makeLong = g.long;
    this.lastNodes = this.hazeNodes;
    // Marked, so the frame report times the haze volume's computes apart. Marked, not named: a name is written into the program
    // (`bindingCensus.ts`), a mark is kept beside it.
    markComputes(this.hazeNodes, COMPUTE_MARKS.haze);
    markComputes([g.shafts.shade, g.shafts.looks, g.shafts.round, g.shafts.sum, g.thin], COMPUTE_MARKS.haze);
    this.reads = g.reads;
    this.writeRecord();
  }

  /** The graphs' readers (built once, with the tables' own nodes). */
  private readonly reads: GraphReads;

  /** The haze volume standing now: a graph built later takes it, never the one the tables were made with. */
  get volumeNow(): Storage3DTexture {
    return this.volume;
  }

  /** A node made over the haze volume, kept (weakly) so a volume made again reaches it (`swapVolumes`); answers the node. */
  keepVolumeNode<N>(node: N): N {
    return this.volumeNodes.keep(node);
  }

  /** The same for a node over the cells. */
  keepCellNode<N>(node: N): N {
    return this.cellNodes.keep(node);
  }

  /** And over the flat picture, which every reader built later takes as it stands now. */
  get flatNow(): StorageTexture {
    return this.flat;
  }

  keepFlatNode<N>(node: N): N {
    return this.flatNodes.keep(node);
  }

  /** The cells and the shafts' pictures standing now, and a node over the shade of the shafts' cells or over one of the sun's maps kept the same way. */
  get cellsNow(): Storage3DTexture {
    return this.cells;
  }

  get shaftPictures(): { shade: Storage3DTexture; looks: Storage3DTexture; round: Storage3DTexture; maps: readonly THREE.DepthTexture[] } {
    return { shade: this.shade, looks: this.looks, round: this.round, maps: this.noMaps };
  }

  keepShadeNode<N>(node: N): N {
    return this.shadeNodes.keep(node);
  }

  keepMapNode<N>(i: number, node: N): N {
    return this.mapNodes[i].keep(node);
  }

  /** The record the tables follow (the twin's blended record): read by reference, compared each frame. */
  follow(record: AirRecord): void {
    this.record = record;
  }

  // ---------------------------------------------------------------- the readers (the drawers')

  skyRadiance(dir: AirNode): AirNode {
    return this.reads.skyRadiance(dir);
  }

  transmittanceToSpace(dir: AirNode): AirNode {
    return this.reads.transmittanceToSpace(dir);
  }

  hazeAt(ndc: AirNode, distanceM: AirNode, shafts?: boolean): AirNode {
    return this.reads.hazeAt(ndc, distanceM, shafts);
  }

  skyShade(ndc: AirNode, shafts?: boolean): AirNode {
    return this.reads.skyShade(ndc, shafts);
  }

  get shaftsStand(): boolean {
    return this.uNear.x > 0;
  }

  raysTo(way: AirNode, distanceM: AirNode, name: string): AirNode {
    return this.reads.raysTo(way, distanceM, name);
  }

  // Pass 3, wave 1 (maker V): the two tables at any height, for the clouds' light.
  transmittanceAt(heightKm: AirNode, mu: AirNode): AirNode {
    return this.reads.transmittanceAt(heightKm, mu);
  }

  multiScatterAt(heightKm: AirNode, muS: AirNode): AirNode {
    return this.reads.multiScatterAt(heightKm, muS);
  }

  // ---------------------------------------------------------------- the frame

  /** The record's numbers into the uniforms' vectors. */
  private writeRecord(): void {
    const r = this.record;
    this.u0.set(r[F.bottom], r[F.top], r[F.rayH], r[F.mieH]);
    this.u1.set(r[F.rayR], r[F.rayG], r[F.rayB], r[F.mieS]);
    this.u2.set(r[F.ozR], r[F.ozG], r[F.ozB], r[F.mieA]);
    this.u3.set(r[F.ozC], r[F.ozW], r[F.mieG], r[F.sunRadius]);
    this.u4.set(r[F.groundR], r[F.groundG], r[F.groundB], 0);
    this.u5.set(r[F.mieTintR], r[F.mieTintG], r[F.mieTintB]);
    // Pass 2, wave 6: the smoke and ash, its tent's half depth held off nought, its glow in the scene's units.
    this.u6.set(r[F.smokeER], r[F.smokeEG], r[F.smokeEB], r[F.smokeC]);
    this.u7.set(r[F.smokeSR], r[F.smokeSG], r[F.smokeSB], r[F.smokeW] > 1e-6 ? r[F.smokeW] : 1e-6);
    const k = AIR_UNITS.scene;
    this.u8.set(r[F.glowR] * k, r[F.glowG] * k, r[F.glowB] * k, r[F.smokeG]);
  }

  /** `AIR.frame`'s numbers into the frame's uniforms' vectors. */
  private writeFrame(): void {
    const f = AIR.frame;
    this.uSun.copy(f.sunDir);
    this.uSun2.copy(f.sun2Dir);
    this.uMoon.copy(f.moonDir);
    this.uSunTop.set(f.sunTop.r, f.sunTop.g, f.sunTop.b);
    if (f.sun2) this.uSun2Top.set(f.sun2Top.r, f.sun2Top.g, f.sun2Top.b);
    else this.uSun2Top.set(0, 0, 0);
    this.uMoonTop.set(f.moonTop.r, f.moonTop.g, f.moonTop.b);
    // (the sky round's fixer) field by field
    const bt = f.bodyTop;
    this.uBodyTop.x = bt.r;
    this.uBodyTop.y = bt.g;
    this.uBodyTop.z = bt.b;
    const rd = this.uRingDir;
    rd.x = f.ringDir.x;
    rd.y = f.ringDir.y;
    rd.z = f.ringDir.z;
    rd.w = f.ringIn;
    const rt = this.uRingTop;
    rt.x = f.ringTop.r;
    rt.y = f.ringTop.g;
    rt.z = f.ringTop.b;
    rt.w = f.ringOut;
    this.uGain.copy(f.gain);
    const sx = f.sunDir.x;
    const sz = f.sunDir.z;
    const h = Math.sqrt(sx * sx + sz * sz);
    this.uView.set(f.heightKm > 0.001 ? f.heightKm : 0.001, f.overcast, h > 1e-9 ? sx / h : 1, h > 1e-9 ? sz / h : 0);
    // The camera's own height, below the datum too, for the haze volume's march alone (the sky's tables and readers take the held
    // one above).
    this.uHaze.w = f.trueHeightKm;
    this.uSunRadius.x = f.sunRadius;
    storeInto(f, this.uStore);
    // (the sky round, maker L, F) the marches' light: the frame's own, or the stars' full light under the shade
    const A = SHADE_AIR;
    if (A.on === 1) {
      this.uSunAir.set(A.sun[0], A.sun[1], A.sun[2]);
      if (f.sun2) this.uSun2Air.set(A.sun2[0], A.sun2[1], A.sun2[2]);
      else this.uSun2Air.set(0, 0, 0);
    } else {
      this.uSunAir.copy(this.uSunTop);
      this.uSun2Air.copy(this.uSun2Top);
    }
    // (the sky round, maker L, F) the shade's card record, field by field (all nought, off, with no applied system's shade)
    const sh = SKY_MOTION.now !== null ? SKY_MOTION.now.shade : null;
    const U = this.uShade;
    for (let i = 0; i < 7; i++) {
      const v = U[i];
      if (sh !== null) {
        const g = sh.gpu;
        v.x = g[4 * i];
        v.y = g[4 * i + 1];
        v.z = g[4 * i + 2];
        v.w = g[4 * i + 3];
      } else {
        v.x = 0;
        v.y = 0;
        v.z = 0;
        v.w = 0;
      }
    }
  }

  frame(camera: THREE.PerspectiveCamera): void {
    const r = this.renderer;
    this.frames++;
    if (!this.builtOnce || recordMoved(this.built, this.record, REBUILD_SHARE)) {
      this.lastRebuildWhy = this.builtOnce ? 'the record moved (the weather or a dial)' : 'first frame';
      copyRecord(this.record, this.built);
      this.builtOnce = true;
      this.writeRecord();
      this.writeFrame();
      const prev = r.getRenderTarget();
      try {
        r.setRenderTarget(this.tTarget);
        r.render(this.tMesh, FX_CAMERA);
        r.setRenderTarget(this.msTarget);
        r.render(this.msMesh, FX_CAMERA);
      } finally {
        r.setRenderTarget(prev);
      }
      this.rebuilds++;
      this.lastRebuildFrame = this.frames;
    } else this.writeFrame();
    this.camTurn.compose(this.zero, camera.quaternion, this.one);
    this.projInv.copy(camera.projectionMatrixInverse);
    // The quality, the shafts' switch or the Shadows one moved (a menu's), or the land did: the pictures made again before the computes write
    // them and the scene's passes read the haze's. With Shadows off neither a wall nor a hill throws a shade in the air, so none stand. By night
    // they do, resting: to lay the volume anew at sundown would be a stop in play. The long rays stand where a land stands that their program
    // is built for.
    const near = SHAFTS.on && HAZE_PASS.stands && shaftsCounted() && r.shadowMap.enabled ? SHAFTS.slices : 0;
    const thin = near > 0 ? SHAFTS.thin : 0;
    const words = this.landNow();
    if (words !== null && words !== this.longWords) void this.standLand();
    const long = near > 0 && words !== null && this.longBuilt ? SHAFTS.long : 0;
    const suns = long > 0 && AIR.frame.sun2 ? 2 : 1;
    if (this.hazeTier !== HAZE_TIER.name || this.uNear.x !== near || this.thin.ways !== thin || this.long.lines !== long || this.long.suns !== suns || (near > 0 && (this.uNear.y !== SHAFTS.far || this.uNearCell.x !== SHAFTS.cols || this.uNearCell.y !== SHAFTS.rows))) this.sizeHaze(HAZE_TIER.name, near, thin, long, suns);
    const shaded = near > 0 && this.tellShafts(camera);
    // The camera against the one the shade is laid for: both places in doubles, and only what is between them handed to the card.
    const cw = camera.matrixWorld.elements;
    this.uSunCam.x = cw[12] - SUN_CAM[0];
    this.uSunCam.y = cw[13] - SUN_CAM[1];
    this.uSunCam.z = cw[14] - SUN_CAM[2];
    this.uSunCam.w = cw[13];
    // The shade's numbers, for this camera and the volume's size now, and whose light it is kept out of.
    const y = this.uRays;
    const e = this.projInv.elements;
    y.x = HAZE_RAYS.strength;
    y.y = (2 * e[0]) / this.uHaze.x;
    y.z = (2 * e[5]) / this.uHaze.y;
    this.tellWhose();
    const nodes = near > 0 ? this.tellRays(shaded) : this.hazeNodes;
    this.murk.write(cw, this.record, CLOUD_FEED.drift);
    this.uStore.y = HAZE_PASS.stands ? 1 : 0;
    const prev = r.getRenderTarget();
    try {
      r.setRenderTarget(this.svTarget);
      r.render(this.svMesh, FX_CAMERA);
    } finally {
      r.setRenderTarget(prev);
    }
    // In a room neither the world nor the sky is seen from (`cloudSaving.ts`) no pixel reads the volume, so it is left as it is, but for
    // one filled at another factor than the one it would be read back by now.
    const worked = !SHUT.now || this.hazeStore !== this.uStore.x;
    if (worked) {
      r.compute(nodes);
      this.hazeStore = this.uStore.x;
    }
    this.roundHolds = worked && shaded;
    this.lastNodes = nodes;
    this.ready = true;
  }

  /**
   * The light shafts for this frame (`airShafts.ts`): the sun's maps as they were last drawn, a frame ago or longer where one is held, each
   * with the matrix it was drawn by, so a shade stands where it stood in the world and only what moved itself is late; and the grids of the
   * shade round about, put down on whole cells of the world. Answers whether there is a sun to throw a shade.
   */
  private tellShafts(camera: THREE.PerspectiveCamera): boolean {
    const lights = (SHAFT_SUN.node?.lights ?? NO_LIGHTS) as { shadow: Any }[];
    let maps = lights.length === 3;
    for (let i = 0; i < 3 && maps; i++) maps = !!lights[i].shadow.map?.depthTexture;
    for (let i = 0; i < 3; i++) {
      const map = maps ? lights[i].shadow.map.depthTexture : this.noMaps[i];
      if (map === this.maps[i]) continue;
      this.maps[i] = map;
      this.mapNodes[i].setAll(map);
    }
    const N = this.uNear;
    if (maps) {
      N.z = SHAFT_SUN.node.maxFar;
      N.w = Math.log(N.z / SHAFT_FROM_M);
    }
    const e = this.projInv.elements;
    const cell = this.uNearCell;
    cell.z = (2 * e[0]) / cell.x;
    cell.w = (2 * e[5]) / cell.y;
    const L = this.uNearLight;
    // The strength from the sight: the haze air has that one sees so far through, less what this world's has (`setVisibility`'s own rule).
    const r = this.record;
    const lack = ((KOSCHMIEDER * SHAFTS.strength) / SHAFT_SIGHT_KM - r[F.rayG] - r[F.mieS] - r[F.mieA]) * r[F.mieAlbedo];
    L.x = lack > 0 ? lack : 0;
    L.z = SHAFTS.looks;
    this.uNearFrom.z = HAZE_RAYS.far;
    // The maps are drawn for the sun by day and for the moon by night: only the first sun's light is shaded here, by its own maps, and as
    // much as its disc stands over the horizon.
    let share = 0;
    if (maps && SHAFT_SUN.light.visible) {
      const a = SHAFT_SUN.light.position;
      const b = SHAFT_SUN.light.target.position;
      const f = AIR.frame.sunDir;
      const x = a.x - b.x;
      const y = a.y - b.y;
      const z = a.z - b.z;
      let up = Math.min(Math.max(f.y / SUN_WIDE, 0), 1);
      up = up * up * (3 - 2 * up);
      if ((x * f.x + y * f.y + z * f.z) / Math.sqrt(x * x + y * y + z * z) > LIGHT_SAME) share = up * lights[0].shadow.intensity;
      L.w = SHAFT_SUN.node.camera?.reversedDepth === true ? 1 : -1;
    }
    L.y = share;
    SHAFTS_NOW.haze = L.x;
    SHAFTS_NOW.sun = share;
    if (share === 0) return false;
    // Each matrix taken from the world's middle to the camera in doubles: a place off the camera is all the card is handed.
    const c = camera.matrixWorld.elements;
    for (let i = 0; i < 3; i++) {
      const m = this.uNearMaps[i].copy(lights[i].shadow.matrix).elements;
      for (let k = 0; k < 4; k++) m[12 + k] += m[k] * c[12] + m[4 + k] * c[13] + m[8 + k] * c[14];
    }
    // All three look the same way, so where a finer one begins is one depth of the widest: how far that is before the camera by the finer
    // one's own scale, told in the widest's.
    const w = this.uNearMaps[2].elements;
    for (let i = 0; i < 2; i++) {
      const m = this.uNearMaps[i].elements;
      const scale = (w[2] * m[2] + w[6] * m[6] + w[10] * m[10]) / (m[2] * m[2] + m[6] * m[6] + m[10] * m[10]);
      const from = w[14] + ((L.w > 0 ? 1 : 0) - m[14]) * scale;
      if (i === 0) this.uNearFrom.x = from;
      else this.uNearFrom.y = from;
    }
    // The grids stand in the world, so what they hold is good for the next frames too, and a frame works one half of one of them in its turn: a
    // shade that moves is four frames late in them at the most. All of both where one has moved on by a cell, or where the frame before left
    // nothing in them.
    let whole = !this.roundHolds;
    const was = this.roundAt;
    for (let i = 0; i < 2; i++) {
      const g = this.uRound[i];
      for (let k = 0; k < 3; k++) {
        const at = Math.round(c[12 + k] / g.w) * g.w;
        if (at !== was[i * 3 + k]) whole = true;
        was[i * 3 + k] = at;
      }
      g.x = was[i * 3] - c[12];
      g.y = was[i * 3 + 1] - c[13];
      g.z = was[i * 3 + 2] - c[14];
    }
    if (whole) this.roundTurn = 0;
    this.uPages.y = this.roundTurn * ROUND_HALF;
    this.roundTurn = whole || this.roundTurn === 3 ? 0 : this.roundTurn + 1;
    const cells = whole ? ROUND_CELLS * 4 : ROUND_CELLS;
    if (this.shaftLooks.count !== cells) {
      this.shaftLooks.count = cells;
      this.shaftRound.count = cells;
    }
    return true;
  }

  /**
   * Which of the thin rays and the long ones are worked this frame, and what is dispatched for it. The thin ones are the near cells' own put
   * right, so they go out with the light those are worked by (`shaded`). The long ones are the land's shade put right, for each sun by itself:
   * the first while the land is walked for it (`tellWhose`), the second while it is up, and neither on a world whose land throws none.
   */
  private tellRays(shaded: boolean): Any[] {
    const thin = shaded && this.thin.ways > 0;
    if (thin) this.thin.tell(SHAFT_SUN.node.lights, this.uNear);
    else this.thin.rest();
    const stands = this.long.lines > 0;
    const first = stands && this.uWhose.x > 0 && LAND_U.suns[0].a.w > 0;
    const second = stands && this.long.suns > 1 && this.uRays.w > 0 && LAND_U.suns[1].a.w > 0;
    this.long.tell(first, second, this.uNear, LAND_U.suns);
    if (!first && !second) return thin ? this.thinNodes : shaded ? this.shaftNodes : this.quietNodes;
    // A second sun's lines come after the first's, so while it is down they are left out.
    const count = this.long.threads(second);
    if (this.longFan.count !== count) this.longFan.count = count;
    return thin ? this.thinLong : shaded ? this.shaftLong : this.quietLong;
  }

  /** The heights of the land standing now, null where none does. */
  private landNow(): LandWords | null {
    return (GPU.rt?.land() as unknown as LandShadowCard | undefined)?.words ?? null;
  }

  /**
   * The long rays' program made over the heights of the land standing now, whether they are on or not, so that no switch and no quality
   * builds one. The world asks behind its loading screen, where the land's own walk is built, and waits for the answer; a frame that finds
   * another land standing asks for it too, and sends nothing until it is built.
   */
  standLand(): Promise<void> {
    const words = this.landNow();
    if (words === null || words === this.longWords) return this.longBuilding;
    this.longFan?.dispose();
    const fan = this.makeLong(words);
    markComputes([fan], COMPUTE_MARKS.haze);
    this.longFan = fan;
    this.longWords = words;
    this.longBuilt = false;
    this.quietLong = [...this.quietNodes, fan];
    this.shaftLong = [...this.shaftNodes, fan];
    this.thinLong = [...this.thinNodes, fan];
    // Two may be building at once and end in either order: one that is no longer wanted says nothing.
    this.longBuilding = Promise.resolve(this.renderer.compileComputeAsync([fan])).then(
      () => {
        if (this.longWords === words) this.longBuilt = true;
      },
      (err: unknown) => console.warn('air: the long rays\' program was not built, the hills throw none', err),
    );
    return this.longBuilding;
  }

  /**
   * Whose light the shade is kept out of, once a frame. The land's is told by the light the land itself is walked for this frame
   * (`LAND_U`), and never by the one the air thinks the brighter: the two change from the sun to the moon at moments of their own, and
   * between them the sun's light would be shaded by the hills as the moon sees them. A body lends the land's shade as much as its disc
   * stands over the horizon, so its rays go out with it and do not end in one frame when the land is walked for another. The clouds'
   * is told by the light they are baked under, whose own ease at a low sun is in the bake.
   */
  private tellWhose(): void {
    const f = AIR.frame;
    const W = this.uWhose;
    const g = LAND_U.suns[0].a;
    const c = SUN_U.cs1;
    for (let i = 0; i < 3; i++) {
      const b = i === 0 ? f.sunDir : i === 1 ? f.moonDir : f.sun2Dir;
      let up = Math.min(Math.max(b.y / SUN_WIDE, 0), 1);
      up = up * up * (3 - 2 * up);
      if (i === 2) {
        // The second sun has an answer of its own, of the land alone.
        this.uRays.w = up;
        continue;
      }
      // The way across the land and the slope by the land's own rule (`LandRounds.wayOf`), so its answer is known for this body's.
      const flat = Math.sqrt(b.x * b.x + b.z * b.z);
      const s = flat > 1e-6 ? Math.max(b.y / flat, SLOPE_LEAST) : 1e6;
      const along = flat > 1e-6 ? (g.x * b.x + g.y * b.z) / flat : 1;
      const same = (along + g.z * s) / Math.sqrt((1 + g.z * g.z) * (1 + s * s)) > LIGHT_SAME;
      const cloud = c.x * b.x + c.y * b.y + c.z * b.z > LIGHT_SAME ? 1 : 0;
      if (i === 0) {
        W.x = same ? up : 0;
        W.z = cloud;
      } else {
        W.y = same ? up : 0;
        W.w = cloud;
      }
    }
  }

  /**
   * The world is left, and no frame of the air comes in space or between worlds that would see that nothing of the light shafts stands: what
   * their pictures take of the card is let go here. The next world's first frame, behind its loading screen, makes them again.
   */
  letGo(): void {
    if (this.uNear.x > 0) this.sizeHaze(HAZE_TIER.name, 0, 0, 0, 1);
  }

  /**
   * The haze at a quality tier's size, with `near` slices of light shafts before its far ones (nought: none stand, and the volume is laid as
   * the cells are), `thin` ways of thin rays and `long` lines of long ones for `suns` suns (nought: none): the computes' numbers, how many
   * cells and columns they run, and the pictures made again.
   */
  private sizeHaze(tier: HazeTier, near: number, thin: number, long: number, suns: number): void {
    const s = HAZE_SIZES[tier];
    this.hazeTier = tier;
    const g = this.uHaze;
    g.x = s.width;
    g.y = s.height;
    g.z = s.depth;
    const V = this.uVolume;
    const N = this.uNear;
    N.x = near;
    if (near > 0) {
      N.y = SHAFTS.far;
      this.uNearCell.x = SHAFTS.cols;
      this.uNearCell.y = SHAFTS.rows;
      V.set(SHAFTS.cols, SHAFTS.rows, near + SHAFTS.far, SHAFT_FROM_M);
    } else V.set(s.width, s.height, s.depth, firstEndM(s.depth));
    SHAFTS_NOW.sun = 0;
    this.uPages.x = suns + 1;
    this.thin.rest();
    this.long.rest();
    this.swapVolumes(thin, long, suns);
    this.hazeStore = 0;
    this.hazeLight.count = s.width * s.height * s.depth;
    this.hazeSum.count = s.width * s.height;
    this.shaftShade.count = SHAFTS.cols * SHAFTS.rows * near;
    this.shaftSum.count = SHAFTS.cols * SHAFTS.rows;
  }

  /**
   * The haze's pictures made again at the sizes standing now (`newHaze`): a new texture each, every node over the old one handed it,
   * every bind group three lists as holding the old one made again over it, but for a group with a binding a page resize has
   * emptied, which takes the new texture and is left for three to make (`swapTexture.ts`, which says why, and why three's
   * own resize left a draw binding the destroyed one), and only then the old one let go. Three's `Storage3DTexture.setSize`
   * destroyed the volume in place, and the sea's classic material, which three refreshes only in part, kept drawing with it.
   */
  private swapVolumes(thin: number, long: number, suns: number): void {
    const old = [this.volume, this.cells, this.flat, this.shade, this.thin.picture, this.thin.sent, this.long.picture];
    const { x: w, y: h, z: d } = this.uVolume;
    const { volume: vol, cells, flat, shade } = newHaze(w, h, d, this.uHaze.x, this.uHaze.y, this.uHaze.z, this.uNear.x, this.uPages.x);
    this.volume = vol;
    this.haze = vol;
    this.cells = cells;
    this.flat = flat;
    this.shade = shade;
    this.volumeNodes.setAll(vol);
    this.cellNodes.setAll(cells);
    this.flatNodes.setAll(flat);
    this.shadeNodes.setAll(shade);
    const now = [vol, cells, flat, shade, ...this.thin.lay(thin, w, h, this.uNear.x), this.long.lay(long, this.uNear.y, suns)];
    const rebound = rebindTextures(this.renderer, old, () => now);
    this.lastSwap = { frame: this.frames, size: [w, h, d], rebound };
    // A recorded bundle replays the groups it was recorded with: every one recorded again (a solid hazes itself, and so binds
    // the volume, where the scene target carries no see-through layer).
    GPU.rt?.bundles.relight();
    // With three's records out of reach (another revision), the old volumes are kept rather than destroyed under a draw.
    if (rebound !== null) for (const v of old) v.dispose();
  }

  /**
   * Every graph built behind the loading screen: the three passes compiled against their own targets and the computes'
   * pipelines made, then one frame drawn, so nothing of the air is built in play.
   */
  async warm(camera: THREE.PerspectiveCamera): Promise<void> {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const jobs: Promise<unknown>[] = [];
    try {
      for (const [t, m] of [
        [this.tTarget, this.tMesh],
        [this.msTarget, this.msMesh],
        [this.svTarget, this.svMesh],
      ] as const) {
        r.setRenderTarget(t);
        jobs.push(Promise.resolve(r.compileAsync(m, FX_CAMERA)).catch(() => {}));
      }
    } finally {
      r.setRenderTarget(prev);
    }
    // The shafts' computes and the rays' with the haze's own, whether they stand or not, so that no switch and no quality builds one.
    if (typeof r.compileComputeAsync === 'function') jobs.push(Promise.resolve(r.compileComputeAsync([this.hazeSum, ...this.thinNodes])).catch(() => {}), this.standLand());
    await Promise.all(jobs);
    this.frame(camera);
  }

  /**
   * The three drawn tables read back as floats (the proof's: the twin against the card's tables, `airProbe.js`), with the
   * record they were drawn from and the frame's lights and height in force. Not for play: it waits on the card.
   */
  async readBack(): Promise<{ record: number[]; view: number[]; sun: number[]; sun2: number[]; moon: number[]; sunTop: number[]; sun2Top: number[]; moonTop: number[]; gain: number[]; transmittance: Float32Array; multiScatter: Float32Array; skyView: Float32Array; store: number }> {
    const r = this.renderer;
    const read = async (t: THREE.RenderTarget): Promise<Float32Array> => {
      const raw = (await r.readRenderTargetPixelsAsync(t, 0, 0, t.width, t.height)) as ArrayLike<number>;
      const out = new Float32Array(t.width * t.height * 4);
      const half = raw instanceof Uint16Array;
      for (let i = 0; i < out.length; i++) out[i] = half ? THREE.DataUtils.fromHalfFloat(raw[i]) : raw[i];
      return out;
    };
    return {
      record: Array.from(this.built),
      view: this.uView.toArray(),
      sun: this.uSun.toArray(),
      sun2: this.uSun2.toArray(),
      moon: this.uMoon.toArray(),
      sunTop: this.uSunTop.toArray(),
      sun2Top: this.uSun2Top.toArray(),
      moonTop: this.uMoonTop.toArray(),
      gain: this.uGain.toArray(),
      transmittance: await read(this.tTarget),
      multiScatter: await read(this.msTarget),
      // The sky view is stored times the frame's store (`AIR_STORE`, or the dark night's power of two); read back in the scene's units, as the readers read it.
      skyView: unstore(await read(this.svTarget), this.uStore.x),
      store: this.uStore.x,
    };
  }

  /** The haze volume's probe: a float target of its slices laid down one under another and the draw that copies them (the proof's alone, made when it is asked for). */
  private hazeProbe: { size: string; target: THREE.RenderTarget; mesh: THREE.Mesh } | null = null;

  /**
   * The haze volume read back as floats (the proof's: held against the twin's direct sums along each texel's ray), with the camera
   * turn, the projection's inverse and the frame's lights it was computed with. Its slices are laid one under another in a float
   * target, each texel fetched at its centre, so texel (x, y, slice) is row `slice · height + y` of the copy as `uv()` counts it.
   * Its one draw is made the first time it is asked at a size (`compileAsync` before it draws, so no frame meets it unbuilt) and
   * never in play. The march it reads starts at `trueHeightKm`, the camera's own height (below the datum too, never held), and runs
   * past the planet's sphere to each slice's own distance, a sample under the sphere taken at the sphere (the twin's
   * `viewRadiance(..., pastGround = true)` from `bottom + trueHeightKm`).
   */
  async readHaze(): Promise<{ record: number[]; camTurn: number[]; projInv: number[]; view: number[]; trueHeightKm: number; sun: number[]; sun2: number[]; moon: number[]; sunTop: number[]; sun2Top: number[]; moonTop: number[]; gain: number[]; store: number; width: number; height: number; depth: number; endsM: number[]; volume: Float32Array }> {
    const r = this.renderer;
    const { x: W, y: H, z: D } = this.uVolume;
    const size = `${W} ${H} ${D}`;
    if (this.hazeProbe && this.hazeProbe.size !== size) {
      this.hazeProbe.target.dispose();
      (this.hazeProbe.mesh.material as THREE.Material).dispose();
      this.hazeProbe = null;
    }
    if (!this.hazeProbe) {
      const target = new THREE.RenderTarget(W, H * D, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false });
      target.texture.minFilter = target.texture.magFilter = THREE.NearestFilter;
      target.texture.generateMipmaps = false;
      const m = chainMaterial('air-haze-probe');
      m.fragmentNode = Fn(() => {
        const at = uv();
        const x = at.x.mul(W).floor().toVar('airHpX');
        const y = at.y.mul(H * D).floor().toVar('airHpY');
        const slice = y.div(H).floor().toVar('airHpS');
        const iy = y.sub(slice.mul(H)).toVar('airHpIy');
        return this.keepVolumeNode(texture3D(this.volume, vec3(x.add(0.5).div(W), iy.add(0.5).div(H), slice.add(0.5).div(D)))).level(0);
      })();
      const mesh = chainMesh(m);
      const prev = r.getRenderTarget();
      try {
        r.setRenderTarget(target);
        await Promise.resolve(r.compileAsync(mesh, FX_CAMERA)).catch(() => {});
      } finally {
        r.setRenderTarget(prev);
      }
      this.hazeProbe = { size, target, mesh };
    }
    const p = this.hazeProbe;
    const words = {
      record: Array.from(this.built),
      camTurn: Array.from(this.camTurn.elements),
      projInv: Array.from(this.projInv.elements),
      view: this.uView.toArray(),
      trueHeightKm: this.uHaze.w,
      sun: this.uSun.toArray(),
      sun2: this.uSun2.toArray(),
      moon: this.uMoon.toArray(),
      sunTop: this.uSunTop.toArray(),
      sun2Top: this.uSun2Top.toArray(),
      moonTop: this.uMoonTop.toArray(),
      gain: this.uGain.toArray(),
    };
    const prev = r.getRenderTarget();
    try {
      r.setRenderTarget(p.target);
      r.render(p.mesh, FX_CAMERA);
    } finally {
      r.setRenderTarget(prev);
    }
    const raw = (await r.readRenderTargetPixelsAsync(p.target, 0, 0, W, H * D)) as ArrayLike<number>;
    const volume = new Float32Array(W * H * D * 4);
    const half = raw instanceof Uint16Array;
    for (let i = 0; i < volume.length; i++) volume[i] = half ? THREE.DataUtils.fromHalfFloat(raw[i]) : raw[i];
    // The haze's light (its texels' rgb) read back in the scene's units; what gets through (a share) is stored as it is.
    unstore(volume, this.uStore.x);
    return { ...words, store: this.uStore.x, width: W, height: H, depth: D, endsM: this.endsM(), volume };
  }

  /** How far each slice of the volume standing now ends from the eye, metres (`sliceEnd` and `sliceSteps` in `makeGraphs`). */
  private endsM(): number[] {
    const N = this.uNear;
    return Array.from({ length: this.uVolume.z }, (_, i) => {
      if (N.x === 0) return HAZE_REACH_M * ((i + 0.5) / this.uVolume.z) ** 2;
      return i < N.x ? nearSliceEnd(LAW_NUM, i, N.x, N.w) : farSliceEnd(LAW_NUM, (i - N.x + 1) / N.y, N.z, HAZE_REACH_M - N.z);
    });
  }

  /**
   * Each piece drawn `n` times on its own and the card waited out after each run (the proof's cost, `airProbe.js`): the
   * wall milliseconds a draw of the transmittance, the multiple scattering, the sky view and the haze volume, the encoding
   * on this thread and the card's work together, so an upper bound on the card's own time. Not for play.
   */
  async bench(n = 200): Promise<Record<string, number>> {
    const r = this.renderer;
    const device = r.backend?.device;
    const idle = async (): Promise<void> => {
      if (device?.queue?.onSubmittedWorkDone) await device.queue.onSubmittedWorkDone();
    };
    const prev = r.getRenderTarget();
    const out: Record<string, number> = {};
    try {
      for (const [name, t, m] of [
        ['transmittance', this.tTarget, this.tMesh],
        ['multiScatter', this.msTarget, this.msMesh],
        ['skyView', this.svTarget, this.svMesh],
      ] as const) {
        await idle();
        const t0 = performance.now();
        for (let i = 0; i < n; i++) {
          r.setRenderTarget(t);
          r.render(m, FX_CAMERA);
        }
        await idle();
        out[name] = (performance.now() - t0) / n;
      }
      r.setRenderTarget(prev);
      await idle();
      const t0 = performance.now();
      for (let i = 0; i < n; i++) r.compute(this.lastNodes);
      await idle();
      out.haze = (performance.now() - t0) / n;
      await idle();
      const t1 = performance.now();
      for (let i = 0; i < n; i++) {
        r.setRenderTarget(null);
        r.setRenderTarget(prev);
      }
      await idle();
      out.empty = (performance.now() - t1) / n;
    } finally {
      r.setRenderTarget(prev);
    }
    return out;
  }

  report(): Record<string, unknown> {
    return {
      ready: this.ready,
      sizes: AIR_SIZES,
      hazeReachM: HAZE_REACH_M,
      steps: TABLE_STEPS,
      // The haze volume as it stands, and its last remaking (the bind groups made again over the new volume; null until the quality moved).
      haze: { quality: this.hazeTier, ...HAZE_SIZES[this.hazeTier] },
      // The volume the drawers read, finer than the cells while the light shafts stand, and what the shafts make of this frame.
      volume: { columns: this.uVolume.x, rows: this.uVolume.y, slices: this.uVolume.z, near: this.uNear.x },
      shafts: { ...shaftsReport(), computes: this.lastNodes.length },
      // The thin rays and the long ones: whether the last frame worked them, what they are laid in, and what that takes of the card's memory.
      thinRays: { worked: this.thin.sun.w > 0.5, lines: FAN.lines, ways: this.thin.ways, distances: this.thin.ways > 0 ? this.thin.law.y : 0, MB: +this.thin.mb.toFixed(1) },
      longRays: { worked: [this.long.on.x > 0.5, this.long.on.y > 0.5], built: this.longBuilt, lines: this.long.lines, distances: this.long.lines > 0 ? this.long.far : 0, suns: this.long.suns, MB: +this.long.mb.toFixed(1) },
      hazeRemade: this.lastSwap,
      rebuilds: this.rebuilds,
      lastRebuild: { frame: this.lastRebuildFrame, framesAgo: this.lastRebuildFrame < 0 ? null : this.frames - this.lastRebuildFrame, why: this.lastRebuildWhy },
      frames: this.frames,
      record: recordWords(this.built),
    };
  }

  /** The uniform objects, for the graphs (built once). */
  get u(): { u0: THREE.Vector4; u1: THREE.Vector4; u2: THREE.Vector4; u3: THREE.Vector4; u4: THREE.Vector4; u5: THREE.Vector3; u6: THREE.Vector4; u7: THREE.Vector4; u8: THREE.Vector4; view: THREE.Vector4; sun: THREE.Vector3; sun2: THREE.Vector3; moon: THREE.Vector3; sunTop: THREE.Vector3; sun2Top: THREE.Vector3; moonTop: THREE.Vector3; gain: THREE.Vector3; sunRadius: THREE.Vector2; store: THREE.Vector2; camTurn: THREE.Matrix4; projInv: THREE.Matrix4; volume: Storage3DTexture; cells: Storage3DTexture; shade: THREE.Vector4[]; sunAir: THREE.Vector3; sun2Air: THREE.Vector3; bodyTop: THREE.Vector3; ringDir: THREE.Vector4; ringTop: THREE.Vector4; sunCam: THREE.Vector4; haze: THREE.Vector4; rays: THREE.Vector4; whose: THREE.Vector4; murk: MurkHeld; flat: StorageTexture; volumeSize: THREE.Vector4; near: THREE.Vector4; nearCell: THREE.Vector4; nearLight: THREE.Vector4; nearMaps: THREE.Matrix4[]; nearFrom: THREE.Vector3; round: THREE.Vector4[]; pages: THREE.Vector2 } {
    return { u0: this.u0, u1: this.u1, u2: this.u2, u3: this.u3, u4: this.u4, u5: this.u5, u6: this.u6, u7: this.u7, u8: this.u8, view: this.uView, sun: this.uSun, sun2: this.uSun2, moon: this.uMoon, sunTop: this.uSunTop, sun2Top: this.uSun2Top, moonTop: this.uMoonTop, gain: this.uGain, sunRadius: this.uSunRadius, store: this.uStore, camTurn: this.camTurn, projInv: this.projInv, volume: this.volume, cells: this.cells, shade: this.uShade, sunAir: this.uSunAir, sun2Air: this.uSun2Air, bodyTop: this.uBodyTop, ringDir: this.uRingDir, ringTop: this.uRingTop, sunCam: this.uSunCam, haze: this.uHaze, rays: this.uRays, whose: this.uWhose, murk: this.murk, flat: this.flat, volumeSize: this.uVolume, near: this.uNear, nearCell: this.uNearCell, nearLight: this.uNearLight, nearMaps: this.uNearMaps, nearFrom: this.uNearFrom, round: this.uRound, pages: this.uPages };
  }

  /** The targets' textures, for the graphs. */
  get targets(): { t: THREE.Texture; ms: THREE.Texture; sv: THREE.Texture } {
    return { t: this.tTarget.texture, ms: this.msTarget.texture, sv: this.svTarget.texture };
  }
}

interface GraphReads {
  skyRadiance(dir: AirNode): AirNode;
  transmittanceToSpace(dir: AirNode): AirNode;
  hazeAt(ndc: AirNode, distanceM: AirNode, shafts?: boolean): AirNode;
  skyShade(ndc: AirNode, shafts?: boolean): AirNode;
  raysTo(way: AirNode, distanceM: AirNode, name: string): AirNode;
  // Pass 3, wave 1 (maker V): the transmittance and the multiple scattering at any height (km over the surface).
  transmittanceAt(heightKm: AirNode, mu: AirNode): AirNode;
  multiScatterAt(heightKm: AirNode, muS: AirNode): AirNode;
}

/** The layers and the cells of one half of one of the two grids of the shade round about. */
const ROUND_HALF = SHAFT_ROUND.across / 2;
const ROUND_CELLS = SHAFT_ROUND.across * SHAFT_ROUND.high * ROUND_HALF;
/** Where the shade round about reads its neighbours, in cells off its own middle: eight filtered reads, over which three cells each way weigh 3, 2 and 3. */
const ROUND_READS: readonly (readonly [number, number, number])[] = [-0.75, 0.75].flatMap((x) => [-0.75, 0.75].flatMap((y) => [-0.75, 0.75].map((z) => [x, y, z] as const)));

/**
 * The node graphs: the three drawn tables, the haze's computes, the rays' (the long ones' made over the heights of a land) and the readers, over
 * the tables' uniform objects and targets.
 */
function makeGraphs(t: Tables): { transmittance: NodeMaterial; multiScatter: NodeMaterial; skyView: NodeMaterial; hazeLight: Any; hazeSum: Any; shafts: { shade: Any; looks: Any; round: Any; sum: Any }; thin: Any; long: (words: LandWords) => Any; nodes: AirNodes; reads: GraphReads } {
  const U = t.u;
  const T = t.targets;
  // Every number in the render group, read once a render (and at every compute dispatch, which refreshes all its
  // bindings): three refreshes an object-group uniform only at a full refresh of the draw, while these are written in
  // place, so in the object group the card read the record as nought (every table blank: webgpu.md).
  const live = (v: unknown): Any => uniform(v).setGroup(renderGroup);
  const u0 = live(U.u0);
  const u1 = live(U.u1);
  const u2 = live(U.u2);
  const u3 = live(U.u3);
  const u4 = live(U.u4);
  // Pass 2, wave 4a: the haze's colour (each channel's share of the Mie scattering; its extinction stays grey).
  const mieTint = live(U.u5);
  // Pass 2, wave 6: the smoke and ash and the glow from below (nought but the shape with none).
  const u6 = live(U.u6);
  const u7 = live(U.u7);
  const u8 = live(U.u8);
  const view = live(U.view);
  const sunDir = live(U.sun);
  const sun2Dir = live(U.sun2);
  const moonDir = live(U.moon);
  const sunTop = live(U.sunTop);
  const sun2Top = live(U.sun2Top);
  const moonTop = live(U.moonTop);
  const gain = live(U.gain);
  const sunRadius = live(U.sunRadius);
  // Pass 2, wave 4b: the sky view's and the haze's light stored times this (a power of two, 1 by day), read back divided.
  const store = live(U.store);
  const storeK = store.x;
  const camTurn = live(U.camTurn);
  const projInv = live(U.projInv);

  const bottom = u0.x;
  const top = u0.y;
  const rayH = u0.z;
  const mieH = u0.w;
  const rayS = u1.xyz;
  const mieS = u1.w;
  const ozA = u2.xyz;
  const mieA = u2.w;
  const ozC = u3.x;
  const ozW = u3.y;
  const mieG = u3.z;
  const ground = u4.xyz;
  const heightKm = view.x;
  const smokeE = u6.xyz;
  const smokeC = u6.w;
  const smokeS = u7.xyz;
  const smokeW = u7.w;
  const glowTop = u8.xyz;
  const smokeG = u8.w;

  const TW = AIR_SIZES.transmittance.width;
  const TH = AIR_SIZES.transmittance.height;
  const MW = AIR_SIZES.multiScatter.width;
  const MH = AIR_SIZES.multiScatter.height;
  const SW = AIR_SIZES.skyView.width;
  const SH = AIR_SIZES.skyView.height;

  // ---------------------------------------------------------------- the medium (the twin's `densities`, `rayLength`)
  const densities = (h: Any): Any => {
    const hh = max(h, 0);
    return vec3(exp(hh.negate().div(rayH)), exp(hh.negate().div(mieH)), max(float(0), float(1).sub(abs(h.sub(ozC)).div(ozW))));
  };
  const extinction = (d: Any): Any => rayS.mul(d.x).add(vec3(mieS.add(mieA).mul(d.y))).add(ozA.mul(d.z));
  const hitsGround = (r: Any, mu: Any): Any => mu.lessThan(0).and(r.mul(r).mul(mu.mul(mu).sub(1)).add(bottom.mul(bottom)).greaterThanEqual(0));
  const toTop = (r: Any, mu: Any): Any => max(float(0), r.negate().mul(mu).add(sqrt(max(float(0), r.mul(r).mul(mu.mul(mu).sub(1)).add(top.mul(top))))));
  const toGround = (r: Any, mu: Any): Any => max(float(0), r.negate().mul(mu).sub(sqrt(max(float(0), r.mul(r).mul(mu.mul(mu).sub(1)).add(bottom.mul(bottom))))));
  const rayLength = (r: Any, mu: Any): Any => select(hitsGround(r, mu), toGround(r, mu), toTop(r, mu));
  const unitToTexel = (x: Any, size: number): Any => float(0.5 / size).add(x.mul(1 - 1 / size));
  const texelToUnit = (u: Any, size: number): Any => u.sub(0.5 / size).div(1 - 1 / size);

  // Bruneton's mapping (`airApi.ts`'s `transmittanceUv`).
  const transmittanceUv = (r: Any, mu: Any): Any => {
    const H = sqrt(top.mul(top).sub(bottom.mul(bottom)));
    const rr = clamp(r, bottom, top);
    const rho = sqrt(max(float(0), rr.mul(rr).sub(bottom.mul(bottom))));
    const d = max(float(0), rr.negate().mul(mu).add(sqrt(max(float(0), rr.mul(rr).mul(mu.mul(mu).sub(1)).add(top.mul(top))))));
    const dMin = top.sub(rr);
    const dMax = rho.add(H);
    const xMu = clamp(d.sub(dMin).div(max(dMax.sub(dMin), 1e-6)), 0, 1);
    const xR = clamp(rho.div(H), 0, 1);
    return vec2(unitToTexel(xMu, TW), unitToTexel(xR, TH));
  };
  const transmittanceTo = (r: Any, mu: Any): Any => select(hitsGround(r, mu), vec3(0), texture(T.t, transmittanceUv(r, mu)).level(0).rgb);
  const msUv = (r: Any, muS: Any): Any => vec2(unitToTexel(clamp(muS.mul(0.5).add(0.5), 0, 1), MW), unitToTexel(clamp(r.sub(bottom).div(top.sub(bottom)), 0, 1), MH));
  const psiAt = (r: Any, muS: Any): Any => texture(T.ms, msUv(r, muS)).level(0).rgb;
  const rayleighPhase = (c: Any): Any => float(3 / (16 * PI)).mul(c.mul(c).add(1));
  const miePhase = (c: Any): Any => {
    const g2 = mieG.mul(mieG);
    const den = g2.add(1).sub(mieG.mul(c).mul(2));
    return float(3 / (8 * PI)).mul(float(1).sub(g2)).mul(c.mul(c).add(1)).div(g2.add(2).mul(den).mul(sqrt(den)));
  };
  /** A step's own integral of the light it adds through its own extinction (exact for a step's constant medium). */
  const stepIntegral = (sigma: Any, dt: Any): Any => {
    const st = exp(sigma.negate().mul(dt));
    return vec3(
      select(sigma.x.greaterThan(1e-9), float(1).sub(st.x).div(sigma.x), dt),
      select(sigma.y.greaterThan(1e-9), float(1).sub(st.y).div(sigma.y), dt),
      select(sigma.z.greaterThan(1e-9), float(1).sub(st.z).div(sigma.z), dt),
    );
  };

  // ---------------------------------------------------------------- the smoke and ash (pass 2, wave 6)
  /** The layer's tent at a height `h` km over the ground (the twin's `smokeDensity` at `max(h, 0)`). */
  const smokeAt = (h: Any): Any => max(float(0), float(1).sub(abs(max(h, 0).sub(smokeC)).div(smokeW)));
  /** Its phase (Cornette and Shanks', as the haze's) at its own g. */
  const smokePhase = (c: Any): Any => {
    const g2 = smokeG.mul(smokeG);
    const den = g2.add(1).sub(smokeG.mul(c).mul(2));
    return float(3 / (8 * PI)).mul(float(1).sub(g2)).mul(c.mul(c).add(1)).div(g2.add(2).mul(den).mul(sqrt(den)));
  };
  /** The tent's column from far below to `z` km (`airProfile.js`' `smokeColumnTo`). */
  const smokeColTo = (z: Any): Any => {
    const a = clamp(z.sub(smokeC).add(smokeW), 0, smokeW);
    const b = clamp(z.sub(smokeC), 0, smokeW);
    return a.mul(a).div(smokeW.mul(2)).add(b).sub(b.mul(b).div(smokeW.mul(2)));
  };
  /**
   * The glow from below a scatterer at a height `h` km is lit by (scene units, rgb), every scatterer sending `GLOW_PHASE` of
   * it each way: the lava's upward light dimmed on its way up as diffuse light is through the clear air's, the haze's and the
   * layer's columns under the height (`airProfile.js`' `glowUp`, the twin's `glowUpInto`).
   */
  const glowAt = (h: Any): Any => {
    const hh = max(h, 0);
    const cR = rayH.mul(float(1).sub(exp(hh.negate().div(rayH))));
    const cM = mieH.mul(float(1).sub(exp(hh.negate().div(mieH))));
    const cS = smokeColTo(hh).sub(smokeColTo(float(0)));
    const tau = rayS.mul(cR).add(vec3(mieS.add(mieA).mul(cM))).add(smokeE.mul(cS));
    return glowTop.mul(exp(tau.mul(-DIFFUSIVITY))).mul(GLOW_PHASE);
  };

  /**
   * One light's share of a step's source (`viewRadiance`'s inner loop): `Ltop` its light at the top of the air, `tl` what of it comes
   * straight to the step, `ps` the multiple scattering there, `c` the cosine between the ray and the light. `sM` the haze's scattering
   * by channel (pass 2, wave 4a: its colour times its scattering, a vec3); `sS` (pass 2, wave 6) the smoke and ash's, added after the
   * rest by its own phase (nought with none: a nought added, the sum the base's).
   */
  const lightSum = (Ltop: Any, tl: Any, ps: Any, c: Any, sR: Any, sM: Any, sS: Any): Any => Ltop.mul(tl.mul(sR.mul(rayleighPhase(c)).add(sM.mul(miePhase(c)))).add(ps.mul(sR.add(sM)))).add(Ltop.mul(tl.mul(sS.mul(smokePhase(c))).add(ps.mul(sS))));
  /** The part of that which comes straight from the light, and so the most a shade can keep from the step: its first scattering alone. */
  const straight = (Ltop: Any, tl: Any, c: Any, sR: Any, sM: Any, sS: Any): Any => Ltop.mul(tl).mul(sR.mul(rayleighPhase(c)).add(sM.mul(miePhase(c))).add(sS.mul(smokePhase(c))));
  /** The same at a place `px` km off the planet's middle (`rr` its length) on a ray `d`, for a light toward `L`: both slow tables read there. */
  const lightSource = (px: Any, rr: Any, d: Any, L: Any, Ltop: Any, sR: Any, sM: Any, sS: Any): Any => {
    const muL = px.dot(L).div(rr);
    return lightSum(Ltop, transmittanceTo(rr, muL), psiAt(rr, muL), d.dot(L), sR, sM, sS);
  };

  // ---------------------------------------------------------------- an eclipse's shadow in the air (the sky round, maker L, F)
  // `skyShade.ts`' card record: the shadow's plane square to the sun (e1, e2), kappa (how fast the occluder's offset from the sun
  // moves a km across), each sun's offset there and disc, the occluder's radius and its band's two edges, the ring, the air's
  // light through the inner and outer band, the eclipse dial, and the two suns' on. Off, every factor is 1 exactly (`select`).
  const sunAir = live(U.sunAir);
  const sun2Air = live(U.sun2Air);
  const sv0 = live(U.shade[0]);
  const sv1 = live(U.shade[1]);
  const sv2 = live(U.shade[2]);
  const sv3 = live(U.shade[3]);
  const sv4 = live(U.shade[4]);
  const sv5 = live(U.shade[5]);
  const sv6 = live(U.shade[6]);
  /** The smooth share a disc of radius `r` covers of one of radius `rs`, `dl` apart (`skyShade.ts`' `smoothShareReg`). */
  const shareOf = (rs: Any, r: Any, dl: Any): Any => {
    const lo = abs(rs.sub(r));
    const t = clamp(dl.sub(lo).div(max(rs.add(r).sub(lo), 1e-6)), 0, 1);
    const s = t.mul(t).mul(float(3).sub(t.mul(2)));
    return min(r.mul(r).div(max(rs.mul(rs), 1e-12)), 1).mul(float(1).sub(s));
  };
  /** The share of a sun's light reaching a sample `v` km from the eye (offset `dX`, `dY` at the eye, disc `rs`, `on`). */
  const shadeAt = (v: Any, dX: Any, dY: Any, rs: Any, on: Any): Any => {
    const qx = dX.sub(sv0.w.mul(v.dot(sv0.xyz)));
    const qy = dY.sub(sv0.w.mul(v.dot(sv1.xyz)));
    const dl = sqrt(qx.mul(qx).add(qy.mul(qy)));
    const s0 = shareOf(rs, sv2.w, dl);
    const sm = shareOf(rs, sv3.x, dl);
    const s1 = shareOf(rs, sv3.y, dl);
    const tin = vec3(sv4.x, sv4.y, sv4.z);
    const tout = vec3(sv5.x, sv5.y, sv5.z);
    const L = vec3(float(1).sub(s1)).add(tout.mul(s1.sub(sm))).add(tin.mul(sm.sub(s0))).add(tin.mul(sv3.z.mul(s0)));
    return select(on.greaterThan(0.5), vec3(1).sub(vec3(1).sub(L).mul(sv1.w)), vec3(1));
  };
  const shade1 = (v: Any): Any => shadeAt(v, sv2.x, sv2.y, sv2.z, sv6.x);
  const shade2 = (v: Any): Any => shadeAt(v, sv4.w, sv5.w, sv6.y, sv3.w);

  /**
   * A view ray's light and transmittance from a point (0, r, 0) along a unit world direction `d`, `steps` steps by the square
   * of their place, to the ray's end or `maxT` km: into the two vars handed in.
   */
  const march = (r: Any, d: Any, maxT: Any, steps: number, L: Any, Tr: Any): void => {
    const len = min(rayLength(r, d.y), maxT);
    const prev = float(0).toVar();
    Loop({ start: 0, end: steps, type: 'int', condition: '<' }, ({ i }: Any) => {
      const u = float(i).add(1).div(steps);
      const e1 = len.mul(u).mul(u).toVar('airVE');
      const dt = e1.sub(prev).toVar('airVDt');
      const tm = prev.add(dt.mul(0.5)).toVar('airVTm');
      const p = vec3(d.x.mul(tm), r.add(d.y.mul(tm)), d.z.mul(tm)).toVar('airVP');
      const rr = p.length().toVar('airVR');
      const m = densities(rr.sub(bottom)).toVar('airVM');
      const sR = rayS.mul(m.x).toVar('airVSR');
      const sM = mieTint.mul(mieS.mul(m.y)).toVar('airVSM');
      // Pass 2, wave 6: the smoke and ash's tent here, its scattering, and its extinction added after the rest.
      const dS = smokeAt(rr.sub(bottom)).toVar('airVDS');
      const sS = smokeS.mul(dS).toVar('airVSS');
      const sigma = extinction(m).add(smokeE.mul(dS)).toVar('airVSig');
      const S = lightSource(p, rr, d, sunDir, sunAir.mul(shade1(d.mul(tm))), sR, sM, sS).add(lightSource(p, rr, d, sun2Dir, sun2Air.mul(shade2(d.mul(tm))), sR, sM, sS)).add(lightSource(p, rr, d, moonDir, moonTop, sR, sM, sS)).add(sR.add(sM).add(sS).mul(glowAt(rr.sub(bottom))));
      L.addAssign(Tr.mul(S).mul(stepIntegral(sigma, dt)));
      Tr.mulAssign(exp(sigma.negate().mul(dt)));
      prev.assign(e1);
    });
  };

  // ---------------------------------------------------------------- the transmittance (`opticalDepth` at the card's size)
  const tMat = chainMaterial('air-transmittance');
  tMat.fragmentNode = Fn(() => {
    const at = uv();
    const xMu = clamp(texelToUnit(at.x, TW), 0, 1);
    const xR = clamp(texelToUnit(at.y, TH), 0, 1);
    const H = sqrt(top.mul(top).sub(bottom.mul(bottom)));
    const rho = H.mul(xR);
    const r = sqrt(rho.mul(rho).add(bottom.mul(bottom))).toVar('airTR');
    const dMin = top.sub(r);
    const dMax = rho.add(H);
    const dd = dMin.add(xMu.mul(dMax.sub(dMin)));
    const mu = clamp(select(dd.lessThan(1e-6), float(1), H.mul(H).sub(rho.mul(rho)).sub(dd.mul(dd)).div(r.mul(dd).mul(2))), -1, 1).toVar('airTMu');
    const len = toTop(r, mu).toVar('airTLen');
    const depth = vec3(0).toVar('airTDepth');
    const prev = float(0).toVar('airTPrev');
    // Segments laid by the square of their place, each at its middle (the twin's `columnDepths`): even steps would first
    // sample the haze's 1.2 km layer at 1.25 km up and miss a sixth of it.
    Loop({ start: 0, end: TABLE_STEPS.transmittance, type: 'int', condition: '<' }, ({ i }: Any) => {
      const u = float(i).add(1).div(TABLE_STEPS.transmittance);
      const e1 = len.mul(u).mul(u).toVar('airTE');
      const dt = e1.sub(prev).toVar('airTDt');
      const tm = prev.add(dt.mul(0.5)).toVar('airTTm');
      const rr = sqrt(tm.mul(tm).add(r.mul(mu).mul(tm).mul(2)).add(r.mul(r)));
      depth.addAssign(extinction(densities(rr.sub(bottom))).mul(dt));
      prev.assign(e1);
    });
    // Pass 2, wave 6: the smoke and ash's tent summed apart over the ray's stretch under the layer's top, by its own even
    // steps (`airProfile.js`' `smokeColumnAlong`, the twin's column table alike), its extinction laid on at the end: with none
    // a nought taken off, the table the base's to the bit.
    const smokeCol = float(0).toVar('airTSmoke');
    const rt = bottom.add(smokeC).add(smokeW);
    const sd = r.mul(r).mul(mu.mul(mu).sub(1)).add(rt.mul(rt)).toVar('airTSd');
    const sq = sqrt(max(sd, 0)).toVar('airTSq');
    const t1 = max(r.negate().mul(mu).sub(sq), 0).toVar('airTS1');
    const t2 = min(r.negate().mul(mu).add(sq), len).toVar('airTS2');
    const sdt = select(sd.greaterThan(0), max(t2.sub(t1), 0), float(0)).div(SMOKE_STEPS).toVar('airTSdt');
    Loop({ start: 0, end: SMOKE_STEPS, type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
      const tm = t1.add(float(k).add(0.5).mul(sdt));
      const rr = sqrt(tm.mul(tm).add(r.mul(mu).mul(tm).mul(2)).add(r.mul(r)));
      smokeCol.addAssign(smokeAt(rr.sub(bottom)));
    });
    return vec4(exp(depth.negate().sub(smokeE.mul(smokeCol.mul(sdt)))), 1);
  })();

  // ---------------------------------------------------------------- the multiple scattering (`psiOf` at the card's size)
  const msMat = chainMaterial('air-multi-scattering');
  msMat.fragmentNode = Fn(() => {
    const at = uv();
    const muS = clamp(texelToUnit(at.x, MW), 0, 1).mul(2).sub(1).toVar('airMsMuS');
    const r = min(bottom.add(clamp(texelToUnit(at.y, MH), 0, 1).mul(top.sub(bottom))).add(0.001), top.sub(0.001)).toVar('airMsR');
    const L = sqrt(max(float(0), float(1).sub(muS.mul(muS))));
    const sun = vec3(L, muS, 0).toVar('airMsSun');
    const L2 = vec3(0).toVar('airMsL2');
    const fms = vec3(0).toVar('airMsF');
    const n = TABLE_STEPS.msDirs;
    Loop({ start: 0, end: n, type: 'int', condition: '<' }, ({ i }: Any) => {
      const fi = float(i);
      const y = float(1).sub(fi.add(0.5).mul(2 / n));
      const s = sqrt(max(float(0), float(1).sub(y.mul(y))));
      const a = fi.mul(GOLDEN);
      const d = vec3(cos(a).mul(s), y, sin(a).mul(s)).toVar('airMsD');
      const len = rayLength(r, d.y).toVar('airMsLen');
      const Tr = vec3(1).toVar('airMsT');
      const Li = vec3(0).toVar('airMsLi');
      const Fi = vec3(0).toVar('airMsFi');
      const prev = float(0).toVar('airMsPrev');
      Loop({ start: 0, end: TABLE_STEPS.ms, type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
        const u = float(k).add(1).div(TABLE_STEPS.ms);
        const e1 = len.mul(u).mul(u).toVar('airME');
        const dt = e1.sub(prev).toVar('airMDt');
        const tm = prev.add(dt.mul(0.5)).toVar('airMTm');
        const p = vec3(d.x.mul(tm), r.add(d.y.mul(tm)), d.z.mul(tm)).toVar('airMP');
        const rr = p.length().toVar('airMR');
        const m = densities(rr.sub(bottom)).toVar('airMM');
        // Pass 2, wave 6: the smoke and ash's scattering and extinction added after the rest (noughts with none).
        const dS = smokeAt(rr.sub(bottom)).toVar('airMDS');
        const sigS = rayS.mul(m.x).add(mieTint.mul(mieS.mul(m.y))).add(smokeS.mul(dS)).toVar('airMSS');
        const sigma = extinction(m).add(smokeE.mul(dS)).toVar('airMSig');
        const tl = transmittanceTo(rr, p.dot(sun).div(rr)).toVar('airMTl');
        const g = stepIntegral(sigma, dt).toVar('airMG');
        Li.addAssign(Tr.mul(sigS).mul(tl).mul(1 / (4 * PI)).mul(g));
        Fi.addAssign(Tr.mul(sigS).mul(g));
        Tr.mulAssign(exp(sigma.negate().mul(dt)));
        prev.assign(e1);
      });
      // The ground's bounce at the ray's end (Lambert's), where the ray meets it.
      If(hitsGround(r, d.y), () => {
        const gp = vec3(d.x.mul(len), r.add(d.y.mul(len)), d.z.mul(len));
        const gr = gp.length();
        const muG = gp.dot(sun).div(gr);
        If(muG.greaterThan(0), () => {
          Li.addAssign(Tr.mul(ground).mul(transmittanceTo(gr, muG)).mul(muG).mul(1 / PI));
        });
      });
      L2.addAssign(Li);
      fms.addAssign(Fi);
    });
    const inv = 1 / n;
    const f = min(fms.mul(inv), vec3(0.99));
    return vec4(L2.mul(inv).div(vec3(1).sub(f)), 1);
  })();

  // ---------------------------------------------------------------- the sky view (`viewRadiance` at the card's size)
  /** The true horizon's dip below the eye's level at the camera's height (`airApi.ts`'s `horizonDip`). */
  const dipOf = (r: Any): Any => acos(clamp(bottom.div(r), 0, 1));
  const svMat = chainMaterial('air-sky-view');
  svMat.fragmentNode = Fn(() => {
    const at = uv();
    const r = bottom.add(max(heightKm, 0.001)).toVar('airSvR');
    const dip = dipOf(r).toVar('airSvDip');
    const x = clamp(texelToUnit(at.x, SW), 0, 1);
    const y = clamp(texelToUnit(at.y, SH), 0, 1);
    const az = x.mul(x).mul(PI);
    const above = y.lessThanEqual(0.5);
    const ta = float(0.5).sub(y).div(0.5);
    const tb = y.sub(0.5).div(0.5);
    const el = select(above, ta.mul(ta).mul(dip.add(PI / 2)).sub(dip), dip.negate().sub(tb.mul(tb).mul(float(PI / 2).sub(dip)))).toVar('airSvEl');
    // The texel's direction in the frame turned so the sun's azimuth is +X, then into the world's.
    const lx = cos(el).mul(cos(az));
    const lz = cos(el).mul(sin(az));
    const cx = view.z;
    const cz = view.w;
    const d = normalize(vec3(lx.mul(cx).sub(lz.mul(cz)), sin(el), lx.mul(cz).add(lz.mul(cx)))).toVar('airSvD');
    const L = vec3(0).toVar('airSvL');
    const Tr = vec3(1).toVar('airSvT');
    march(r, d, float(1e9), TABLE_STEPS.skyView, L, Tr);
    // Stored times the frame's store (`AIR_STORE`, or a dark night's power of two: a night's light has bits of its own
    // there), held under `AIR_STORE_MOST`, read back divided by it.
    return vec4(min(L.mul(gain).mul(storeK), AIR_STORE_MOST), 1);
  })();

  // ---------------------------------------------------------------- the haze volume (on compute)
  // The volume's columns, rows and slices, and the camera's own height (km).
  const hz = live(U.haze);
  const reachKm = HAZE_REACH_M / 1000;
  // The haze's camera off the one the shade is asked from, the shade's own numbers and whose light it is kept out of (`uSunCam`, `uRays`,
  // `uWhose`).
  const sunCam = live(U.sunCam);
  const rays = live(U.rays);
  const whose = live(U.whose);
  // How many times deep the cells are (`newHaze`), and the first layer worked of the shade round about.
  const paged = live(U.pages);
  const pages = paged.x;
  // The murk of the world's places (`murkNodes.ts`).
  const murk = murkOnCard(U.murk);
  // The two slow tables read by a height over the sphere, km from nought to the air's top, and never by a distance from the planet's
  // middle: the card holds 6,360 km to half a metre, and a height worked as one such distance less another goes up in those steps.
  const airDeep = top.sub(bottom);
  /** What comes through the air to a height `h` from a light at the zenith cosine `mu`: `transmittanceTo`'s sums with the squares' differences taken out (nought with the planet between). */
  const throughAt = (h: Any, mu: Any): Any => {
    const a = bottom.add(h).mul(mu);
    const rho2 = h.mul(bottom.mul(2).add(h));
    const H2 = airDeep.mul(top.add(bottom));
    const least = airDeep.sub(h);
    const most = sqrt(rho2).add(sqrt(H2));
    const way = max(float(0), sqrt(max(float(0), a.mul(a).add(H2.sub(rho2)))).sub(a));
    const xMu = clamp(way.sub(least).div(max(most.sub(least), 1e-6)), 0, 1);
    const xH = clamp(sqrt(rho2.div(H2)), 0, 1);
    return select(mu.lessThan(0).and(a.mul(a).greaterThanEqual(rho2)), vec3(0), texture(T.t, vec2(unitToTexel(xMu, TW), unitToTexel(xH, TH))).level(0).rgb);
  };
  /** The multiple scattering at a height `h` under a light at the zenith cosine `mu` (`psiAt`). */
  const roundAt = (h: Any, mu: Any): Any => texture(T.ms, vec2(unitToTexel(clamp(mu.mul(0.5).add(0.5), 0, 1), MW), unitToTexel(h.div(airDeep), MH))).level(0).rgb;
  /** The unit way through the middle of the volume's column `ix`, row `iy`. */
  const cellWay = (ix: Any, iy: Any): Any => {
    const ndc = vec2(float(ix).add(0.5).mul(2).div(hz.x).sub(1), float(iy).add(0.5).mul(2).div(hz.y).sub(1));
    const vp = projInv.mul(vec4(ndc, 0.5, 1));
    const vdir = normalize(vp.xyz.div(vp.w));
    return normalize(camTurn.mul(vec4(vdir, 0)).xyz).toVar('airHzD');
  };
  /**
   * Slice `i` along its ray (km): where it begins and the length of each of its `HAZE_SUB` steps. A slice runs from the slice before's
   * own distance (the camera's, for the first) to its own, w² · reach, and never stops at the planet's sphere: a sky over a world that
   * is one sphere ends a ray there, but the game draws its own land, much of it below the datum (Naboo's northern sea at -210 m), and
   * every pixel reads the volume at its own distance (`hazeAt`).
   */
  const sliceSteps = (i: Any): { from: Any; dt: Any } => {
    const w = float(i).add(0.5).div(hz.z);
    const w0 = max(float(i).sub(0.5), 0).div(hz.z);
    const from = w0.mul(w0).mul(reachKm).toVar('airHzFrom');
    const dt = w.mul(w).mul(reachKm).sub(from).div(HAZE_SUB).toVar('airHDt');
    return { from, dt };
  };
  /**
   * The air `tm` km along the way `d` from the camera's own height, below the datum too: the place off the planet's middle and its
   * distance (for the lights' angles there alone), its height, the medium's densities, the smoke's, and what it takes out of the light.
   * `name` begins the names they are kept by, for a program that asks more than once.
   */
  const airAlong = (d: Any, tm: Any, name = 'airH'): { p: Any; rr: Any; h: Any; m: Any; dS: Any; sigma: Any } => {
    const r = bottom.add(hz.w).toVar(`${name}zR`);
    const p = vec3(d.x.mul(tm), r.add(d.y.mul(tm)), d.z.mul(tm)).toVar(`${name}P`);
    const rr = p.length().toVar(`${name}R`);
    // The height: the camera's own and what the ray has climbed since (its slope, and the planet's curve falling away under it as the
    // small term it is), no great length taken off another. A sample under the sphere is taken at the sphere straight over it.
    const h = clamp(hz.w.add(tm.mul(r.mul(d.y).mul(2).add(tm)).div(rr.add(r))), 0, airDeep).toVar(`${name}H`);
    const m = densities(h).toVar(`${name}M`);
    const dS = smokeAt(h).toVar(`${name}DS`);
    const sigma = extinction(m).add(smokeE.mul(dS)).toVar(`${name}Sig`);
    return { p, rr, h, m, dS, sigma };
  };
  // The haze is worked in two programs. The lights' part, the dear one, is a thread a cell: the card works a cell's few looks side by
  // side with all the others', where one thread a column would take the whole depth's looks one after another and leave most of the
  // card idle. The sum down each column needs no picture but the cells' own light.
  /**
   * What cell (ix, iy, slice) adds to its ray's light, seen from where the slice begins, for each unit of its own optical depth: a
   * number the size of the sky's whatever the cell's thickness, where the light itself, a thin cell's share of a dark night, would
   * fall under a half float's smallest normal. Written times the frame's store.
   *
   * The light is worked as in clear air and what the shade keeps out of it apart from it, never more than all of it: the two are kept
   * side by side, for the sky's own light (`skyShade`) needs the second alone.
   *
   * With murk in the world (`murk`) the first of them is all the light there is, the murk's and the shaded clear air's, for each unit of
   * their thickness together, and the murk's own thickness stands in its fourth number. The second is how much more than that the clear air
   * alone, with nothing in the sun's way, holds for each unit of its own: under nought where the murk is the brighter.
   */
  const hazeLight = Fn(() => {
    const cols = uint(hz.x);
    const layer = cols.mul(uint(hz.y));
    const at = instanceIndex.mod(layer);
    const ix = at.mod(cols);
    const iy = at.div(cols);
    const iz = instanceIndex.div(layer);
    const d = cellWay(ix, iy);
    const { from, dt } = sliceSteps(iz);
    const right = camTurn.mul(vec4(1, 0, 0, 0)).xyz.toVar('airHcRight');
    const up = camTurn.mul(vec4(0, 1, 0, 0)).xyz.toVar('airHcUp');
    const L = vec3(0).toVar('airHcL');
    const gone = vec3(0).toVar('airHcGone');
    const depth = vec3(0).toVar('airHcDeep');
    // With murk: all the light of the cell, seen through all its air, and the murk's own thickness.
    const murky = murk.on().toVar('airHcMurky');
    const both = vec3(0).toVar('airHcBoth');
    const own = float(0).toVar('airHcOwn');
    const lit = float(0).toVar('airHcLit');
    const second = float(0).toVar('airHcSecond');
    Loop({ start: 0, end: HAZE_SUB, type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
      const tm = from.add(dt.mul(float(k).add(0.5))).toVar('airHTm');
      const { p, rr, h, m, dS, sigma } = airAlong(d, tm);
      const sR = rayS.mul(m.x).toVar('airHSR');
      const sM = mieTint.mul(mieS.mul(m.y)).toVar('airHSM');
      const sS = smokeS.mul(dS).toVar('airHSS');
      // What stands in the way at the sample (metres off the shade's camera, its world height), asked once a step for each light: the
      // clouds' shade on whichever body they are baked under (the sun by day, the moon by night), the land's on the body it is walked for,
      // and the land's alone on a second sun. Air under a gap glows, under a deck or behind a hill it dims. The sample stands for the cell's
      // whole width and height there and the step's length, so the land answers over all three: how much of its height the cell covers
      // across a slope is what each of them climbs along it, put together as a box's sides are.
      const hm = tm.mul(1000).toVar('airHHm');
      const tall = (x: Any, z: Any): Any => {
        const climb = (way: Any): Any => way.x.mul(x).add(way.y).add(way.z.mul(z));
        return length(vec3(hm.mul(rays.y).mul(climb(right)), hm.mul(rays.z).mul(climb(up)), dt.mul(1000).mul(climb(d))));
      };
      const place = { offset: sunCam.xyz.add(d.mul(hm)), height: sunCam.w.add(d.y.mul(hm)), air: { tall } };
      const told = sunReach(place);
      const cs = float(told.cloud).toVar('airHCs');
      const ls = float(told.solid).toVar('airHLs');
      const ls2 = float(sunReach(place, null, 2).solid).toVar('airHLs2');
      // Each body by its own share of either answer (`tellWhose`): a share of nought leaves its light whole.
      const kept = (said: Any, share: Any): Any => float(1).sub(share.mul(float(1).sub(said)));
      const lit1 = kept(cs, whose.z).mul(kept(ls, whose.x)).toVar('airHLit1');
      const lit2 = kept(ls2, rays.w).toVar('airHLit2');
      const lit3 = kept(cs, whose.w).mul(kept(ls, whose.y)).toVar('airHLit3');
      const muSun = p.dot(sunDir).div(rr).toVar('airHMu1');
      const muSun2 = p.dot(sun2Dir).div(rr).toVar('airHMu2');
      const muMoon = p.dot(moonDir).div(rr).toVar('airHMu3');
      const top1 = sunAir.mul(shade1(d.mul(tm))).toVar('airHTop1');
      const top2 = sun2Air.mul(shade2(d.mul(tm))).toVar('airHTop2');
      const by1 = throughAt(h, muSun).toVar('airHBy1');
      const by2 = throughAt(h, muSun2).toVar('airHBy2');
      const by3 = throughAt(h, muMoon).toVar('airHBy3');
      const round1 = roundAt(h, muSun).toVar('airHRound1');
      const round2 = roundAt(h, muSun2).toVar('airHRound2');
      const round3 = roundAt(h, muMoon).toVar('airHRound3');
      const glow = glowAt(h).toVar('airHGlow');
      const S = lightSum(top1, by1, round1, d.dot(sunDir), sR, sM, sS)
        .add(lightSum(top2, by2, round2, d.dot(sun2Dir), sR, sM, sS))
        .add(lightSum(moonTop, by3, round3, d.dot(moonDir), sR, sM, sS))
        .add(sR.add(sM).add(sS).mul(glow)).toVar('airHS');
      const took = straight(top1, by1.mul(float(1).sub(lit1)), d.dot(sunDir), sR, sM, sS)
        .add(straight(top2, by2.mul(float(1).sub(lit2)), d.dot(sun2Dir), sR, sM, sS))
        .add(straight(moonTop, by3.mul(float(1).sub(lit3)), d.dot(moonDir), sR, sM, sS));
      lit.addAssign(max(float(1).sub(rays.x.mul(float(1).sub(lit1))), 0).div(HAZE_SUB));
      second.addAssign(max(float(1).sub(rays.x.mul(float(1).sub(lit2))), 0).div(HAZE_SUB));
      const less = min(took.mul(rays.x), S).toVar('airHLess');
      const share = exp(depth.negate()).mul(stepIntegral(sigma, dt)).toVar('airHShare');
      L.addAssign(share.mul(S.sub(less)));
      gone.addAssign(share.mul(less));
      // The murk of the place on this step, where the world has any: its air and the light it gives off beside the clear air's, both seen
      // through both. The shade is kept out of the sun's own light and of what that beam gave back, by the same strength and never more
      // than there is.
      If(murky, () => {
        const here = murk.stretch(d, hm, place.height, dt.mul(1000));
        const M = vec3(0).toVar('airHMurk');
        If(here.thick.greaterThan(0), () => {
          const lights = (top: Any, by: Any, round: Any, way: Any, sine: Any, lit: Any): Any => {
            const q = murk.lit(here, sine, mieG);
            const from = by.mul(miePhase(d.dot(way)).mul(q.beam).add(q.back)).toVar();
            const all = from.add(round.mul(q.round)).toVar();
            return top.mul(all.sub(min(from.mul(float(1).sub(lit)).mul(rays.x), all)));
          };
          M.assign(
            mieTint.mul(here.thick).mul(
              lights(top1, by1, round1, sunDir, muSun, lit1)
                .add(lights(top2, by2, round2, sun2Dir, muSun2, lit2))
                .add(lights(moonTop, by3, round3, moonDir, muMoon, lit3))
                .add(glow),
            ),
          );
        });
        both.addAssign(exp(depth.add(own).negate()).mul(stepIntegral(sigma.add(here.thick), dt)).mul(S.sub(less).add(M)));
        own.addAssign(here.thick.mul(dt));
      });
      depth.addAssign(sigma.mul(dt));
    });
    const one = L.div(max(depth, 1e-12)).toVar('airHcOne');
    const other = gone.div(max(depth, 1e-12)).toVar('airHcOther');
    If(murky, () => {
      const alone = L.add(gone).div(max(depth, 1e-12));
      one.assign(both.div(max(depth.add(own), 1e-12)));
      other.assign(alone.sub(one));
    });
    const keep = (v: Any, beside: Any, page: Any): void => {
      const cell = t.keepCellNode(storageTexture3D(U.cells, ivec3(int(ix), int(iy), page), vec4(clamp(v.mul(storeK), -AIR_STORE_MOST, AIR_STORE_MOST), beside)));
      cell.toWriteOnly();
      cell.toStack();
    };
    keep(one, min(own.mul(MURK_STORE), AIR_STORE_MOST), int(iz));
    // Beside the second, how much of the first sun the clouds and the land let through to the cell: what the shafts' maps stand in front of.
    keep(other, lit, int(iz).add(int(hz.z)));
    // And on a third page how much of a second sun did, for that one's long rays.
    If(pages.greaterThan(2.5), () => {
      keep(vec3(0), second, int(iz).add(int(hz.z).mul(2)));
    });
  })().compute(U.haze.x * U.haze.y * U.haze.z, [64]);
  /**
   * Slice `i` of a column stored as it is passed: the light so far (`L`) as the cells hold it, times the frame's store as the sky view's is,
   * and what gets through, a share, as it is: the air's mean (`Tr`) and the murk's (`by`).
   */
  const keepSlice = (ix: Any, iy: Any, i: Any, L: Any, Tr: Any, by: Any): void => {
    const slice = t.keepVolumeNode(storageTexture3D(U.volume, ivec3(int(ix), int(iy), i), vec4(min(L.mul(gain), AIR_STORE_MOST), Tr.x.add(Tr.y).add(Tr.z).div(3).mul(by))));
    slice.toWriteOnly();
    slice.toStack();
  };
  /** The whole column's two numbers for the flat picture. Nought, and all of it let through, while no haze pass stands to put the sky right by it (`HAZE_PASS`). */
  const keepFlat = (ix: Any, iy: Any, gone: Any, by: Any): void => {
    const flat = t.keepFlatNode(storageTexture(U.flat, ivec2(int(ix), int(iy)), vec4(clamp(gone.mul(gain).mul(store.y), -AIR_STORE_MOST, AIR_STORE_MOST), select(store.y.greaterThan(0.5), by, float(1)))));
    flat.toWriteOnly();
    flat.toStack();
  };
  /**
   * Each column's cells summed from the camera outward, each slice stored as it is passed: the light so far and what gets through. What
   * the shade keeps out is summed the same way beside it, and the whole column's is the flat picture's.
   *
   * With murk the flat picture is what the clear air alone would have given, seen through the whole column's murk, less what there is, and
   * its fourth number what that murk lets through: whoever has the sky's own light that way, which is the clear air's to space, then puts it
   * right by the two (`airHaze.ts`' `skyLeft`). No map is read here: a cell brings its murk's thickness with it. With none the sums are the
   * clear air's own lines, so a world without murk keeps its very numbers.
   */
  const hazeSum = Fn(() => {
    const cols = uint(hz.x);
    const ix = instanceIndex.mod(cols);
    const iy = instanceIndex.div(cols);
    const d = cellWay(ix, iy);
    const L = vec3(0).toVar('airHzL');
    const gone = vec3(0).toVar('airHzGone');
    const Tr = vec3(1).toVar('airHzT');
    // With murk: what it has let through so far, and the light of the clear air alone.
    const murky = murk.on().toVar('airHzMurky');
    const by = float(1).toVar('airHzBy');
    const alone = vec3(0).toVar('airHzAlone');
    Loop({ start: 0, end: int(hz.z), type: 'int', condition: '<' }, ({ i }: Any) => {
      const { from, dt } = sliceSteps(i);
      const cell = vec4(t.keepCellNode(texture3DLoad(U.cells, ivec3(int(ix), int(iy), i)))).toVar('airHzCell');
      const less = vec3(t.keepCellNode(texture3DLoad(U.cells, ivec3(int(ix), int(iy), i.add(int(hz.z))))).rgb).toVar('airHzLess');
      const depth = vec3(0).toVar('airHzDeep');
      Loop({ start: 0, end: HAZE_SUB, type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
        const tm = from.add(dt.mul(float(k).add(0.5))).toVar('airHTm');
        const { sigma } = airAlong(d, tm);
        depth.addAssign(sigma.mul(dt));
      });
      If(murky, () => {
        const own = cell.a.div(MURK_STORE).toVar('airHzOwn');
        L.addAssign(Tr.mul(by).mul(cell.rgb).mul(depth.add(own)));
        alone.addAssign(Tr.mul(cell.rgb.add(less)).mul(depth));
        by.mulAssign(exp(own.negate()));
      }).Else(() => {
        L.addAssign(Tr.mul(cell.rgb).mul(depth));
        gone.addAssign(Tr.mul(less).mul(depth));
      });
      Tr.mulAssign(exp(depth.negate()));
      keepSlice(ix, iy, i, L, Tr, by);
    });
    If(murky, () => {
      gone.assign(alone.mul(by).sub(L));
    });
    keepFlat(ix, iy, gone, by);
  })().compute(U.haze.x * U.haze.y, [64]);

  /**
   * How a picture of `size` columns and rows is read at `at` across the screen (0 to 1) through the smooth reading's four places
   * (`hazeRead.ts`): answers what takes `one`, which reads it, so that several pages read at one place ask for the places once.
   */
  const smoothly = (at: Any, size: Any): ((one: (at: Any) => Any) => Any) => {
    const p = at.mul(size).sub(0.5).toVar();
    const i = floor(p).toVar();
    const x = foldedCubic(p.x.sub(i.x), { float });
    const y = foldedCubic(p.y.sub(i.y), { float });
    const x0 = i.x.add(x.a).add(0.5).div(size.x).toVar();
    const x1 = i.x.add(x.b).add(0.5).div(size.x).toVar();
    const y0 = i.y.add(y.a).add(0.5).div(size.y).toVar();
    const y1 = i.y.add(y.b).add(0.5).div(size.y).toVar();
    return (one) => mix(mix(vec4(one(vec2(x0, y0))), vec4(one(vec2(x1, y0))), x.share), mix(vec4(one(vec2(x0, y1))), vec4(one(vec2(x1, y1))), x.share), y.share);
  };

  // ---------------------------------------------------------------- the light shafts (`airShafts.ts`)
  const near = live(U.near);
  const nearCell = live(U.nearCell);
  const nearLight = live(U.nearLight);
  const nearMaps = U.nearMaps.map((m) => live(m));
  const nearFrom = live(U.nearFrom);
  const rounds = U.round.map((g) => live(g));
  const shaftPictures = t.shaftPictures;
  const mapsNow = nearMaps.map((_, i) => t.keepMapNode(i, textureLoad(shaftPictures.maps[i])));
  /** Looks laid evenly from 0 to 1 laid by a tent's rule, half its foot either way: most by the middle, none at the ends. */
  const tent = (v: Any): Any => {
    const e = v.mul(2).sub(1);
    return e.sign().mul(float(1).sub(sqrt(float(1).sub(abs(e))))).mul(0.5);
  };
  /** The share of an even stretch's own light that comes out of it, `deep` its thickness: all of a thin one's, the less the more of it stands in the way. */
  const outOf = (deep: Any): Any => {
    // Held off nought, where one less a number close to one loses its last digits. Under a thousandth the answer is one, within 5 parts in 10,000.
    const x = max(deep, 1e-3).toVar();
    return float(1).sub(exp(x.negate())).div(x);
  };
  /** The far cells' page at depth `w`, read smoothly by the shafts' finer columns. */
  const cellsAt = (at: Any, w: Any): Any => smoothly(at, hz.xy)((q) => t.keepCellNode(texture3D(t.cellsNow, vec3(q, w))).level(0));
  /**
   * The page beside it, how much of each sun came through, read straight and at a quarter of the price: it is only ever taken out of a light that is
   * read smoothly, and the finer columns' own reading smooths it again, so the two readings cannot be told apart.
   */
  const throughCells = (at: Any, w: Any): Any => vec4(t.keepCellNode(texture3D(t.cellsNow, vec3(at, w))).level(0));
  /** Where the place `mid` metres out stands among the far cells' own slices, a float from the first one's middle; and that place on their page `page`. */
  const farAt = (mid: Any): Any => clamp(sqrt(mid.div(HAZE_REACH_M)).mul(hz.z), 0, hz.z.sub(1));
  const farPage = (s: Any, page: Any): Any => s.add(0.5).div(hz.z).add(page).div(pages);
  /** Metres to the end of the volume's slice `i`, a float: the near ones, and then the far ones. */
  const sliceEnd = (i: Any): Any => select(i.lessThan(near.x.sub(0.5)), nearSliceEnd(LAW, i, near.x, near.w), farSliceEnd(LAW, i.sub(near.x).add(1).div(near.y), near.z, float(HAZE_REACH_M).sub(near.z)));
  /** The unit way through the middle of the shafts' column `x`, row `y`. */
  const wayAt = (x: Any, y: Any): Any => {
    const vp = projInv.mul(vec4(float(x).add(0.5).mul(2).div(nearCell.x).sub(1), float(y).add(0.5).mul(2).div(nearCell.y).sub(1), 0.5, 1));
    return normalize(camTurn.mul(vec4(normalize(vp.xyz.div(vp.w)), 0)).xyz).toVar('airNrD');
  };
  /**
   * Whether nothing stands between the sun and where the finer map `i` begins, 1 or 0, by the widest map's texel at `p`. A finer map
   * begins some way toward the sun from what it is for and draws nothing before that, so the crown of a tree far taller than those by you
   * is in the widest alone: asked by itself, the finer one says there is sun under it, and its edge stands in the air as a straight wall
   * of light. What the finer map drew itself is left to it, whose leaves and corners are the finer ones.
   */
  const nothingBefore = (i: number, p: Any): Any => {
    const c = vec2(p.x, float(1).sub(p.y));
    const texel = float(mapsNow[2].load(ivec2(floor(c.mul(vec2(textureSize(mapsNow[2], 0)))))));
    const held = c.x.greaterThan(0).and(c.x.lessThan(1)).and(c.y.greaterThan(0)).and(c.y.lessThan(1));
    return select(held.and(texel.sub(i === 0 ? nearFrom.x : nearFrom.y).mul(nearLight.w).greaterThan(0)), float(0), float(1));
  };
  /**
   * Whether the maps let the sun through to `o`, metres off the camera: the finest one that holds the place is asked, by one texel, and the
   * widest for what stands before it (`nothingBefore`); past them all, yes, and `open` stays 1. The place is held against the depth the way
   * the maps' own runs.
   */
  const throughMaps = (o: Any): { said: Any; open: Any } => {
    const said = float(1).toVar('airNrSaid');
    const open = int(1).toVar('airNrOpen');
    for (let i = 0; i < 3; i++) {
      If(open.equal(1), () => {
        const q = nearMaps[i].mul(vec4(o, 1)).xyz.toVar(`airNrQ${i}`);
        const c = vec2(q.x, float(1).sub(q.y)).toVar(`airNrC${i}`);
        If(c.x.greaterThan(SHAFT_EDGE).and(c.x.lessThan(1 - SHAFT_EDGE)).and(c.y.greaterThan(SHAFT_EDGE)).and(c.y.lessThan(1 - SHAFT_EDGE)).and(q.z.greaterThan(0)).and(q.z.lessThan(1)), () => {
          const size = vec2(textureSize(mapsNow[i], 0));
          const texel = float(mapsNow[i].load(ivec2(floor(c.mul(size)))));
          said.assign(select(q.z.sub(texel).mul(nearLight.w).greaterThanEqual(0), float(1), float(0)));
          if (i < 2) said.mulAssign(nothingBefore(i, nearMaps[2].mul(vec4(o, 1))));
          open.assign(0);
        });
      });
    }
    return { said, open };
  };
  /** Over the last quarter of the maps' reach their say goes out, and the land's alone is left. */
  const mapsKeep = (way: Any): Any => float(1).sub(smoothstep(near.z.mul(0.75), near.z, way));
  /**
   * How much haze a place's light is worked as if it had besides, a km: what the sight asked for lacks here, less what the murk there
   * has (`held`); `n` of the sun reaches it, `o` of it what is round it. Only with shade about is there any, and all of it once half of what is
   * round about lies in shade, as in a street or a wood: more shade than that makes no shaft stronger.
   */
  const putOn = (n: Any, o: Any, held: Any): Any => max(nearLight.x.sub(held), 0).mul(n).mul(smoothstep(0, 1, clamp(float(1).sub(o).mul(2), 0, 1)));
  // Each near cell: how much of the sun the maps let through to it, over its whole width, height and depth. The looks are laid the same in
  // every cell and in every frame, so there is no grain in the answer; a cell looks as far as its neighbours' middles, less often the
  // farther out, so the shade's edge is laid across them smoothly. The leaves are finer than a cell, so what it says moves a little as it
  // slides over them with a turn of the head, by the root of its looks: the more of them the calmer. So the way to the map is worked once a
  // cell, for the finest one that holds all of it and for the widest, and a look is three products and a texel in each. Each look goes on from
  // the last by the golden share's own kin for two ways at once (1 over 1.3247180 and over its square; for three ways, in `shaftLooks`, over
  // 1.2207441, its square and its cube), which lays them evenly however many there are.
  const shaftShade = Fn(() => {
    const cols = uint(nearCell.x);
    const layer = cols.mul(uint(nearCell.y));
    const at = instanceIndex.mod(layer);
    const ix = at.mod(cols);
    const iy = at.div(cols);
    const iz = instanceIndex.div(layer);
    const d = wayAt(ix, iy);
    const right = camTurn.mul(vec4(1, 0, 0, 0)).xyz.toVar('airNrRight');
    const up = camTurn.mul(vec4(0, 1, 0, 0)).xyz.toVar('airNrUp');
    const to = sliceEnd(float(iz)).toVar('airNrTo');
    const from = select(iz.equal(uint(0)), float(0), sliceEnd(float(iz).sub(1))).toVar('airNrFrom');
    const mid = from.add(to).mul(0.5).toVar('airNrMid');
    const wide = vec2(nearCell.z, nearCell.w).mul(SHAFT_WIDE).toVar('airNrWide');
    const sum = float(0).toVar('airNrSum');
    const open = int(1).toVar('airNrOpen');
    // A place `way` metres off, `a` and `b` of the cell's width and height aside of its middle, stands at (along + aside a + high b) way + eye in a map.
    const inMap = (i: number): { along: Any; aside: Any; high: Any; eye: Any } => {
      const turned = (v: Any): Any => nearMaps[i].mul(vec4(v, 0)).xyz;
      return {
        along: turned(d).toVar(`airNrA${i}`),
        aside: turned(right).mul(wide.x).toVar(`airNrB${i}`),
        high: turned(up).mul(wide.y).toVar(`airNrC${i}`),
        eye: nearMaps[i].mul(vec4(0, 0, 0, 1)).xyz.toVar(`airNrE${i}`),
      };
    };
    const widest = inMap(2);
    for (let i = 0; i < 3; i++) {
      If(open.equal(1), () => {
        const { along, aside, high, eye } = i < 2 ? inMap(i) : widest;
        const q = along.mul(mid).add(eye).toVar(`airNrM${i}`);
        const reach = abs(along).mul(to.sub(from)).add(abs(aside).add(abs(high)).mul(to)).mul(0.5).toVar(`airNrR${i}`);
        const [least, most] = [SHAFT_EDGE, 1 - SHAFT_EDGE];
        const holds = (p: Any, r: Any): Any =>
          p.x.sub(r.x).greaterThan(least).and(p.x.add(r.x).lessThan(most)).and(p.y.sub(r.y).greaterThan(least)).and(p.y.add(r.y).lessThan(most)).and(p.z.sub(r.z).greaterThan(0)).and(p.z.add(r.z).lessThan(1));
        // The widest takes every cell the finer ones do not hold, and what of it lies past its own edge is in the sun.
        const ask = (): void => {
          const size = vec2(textureSize(mapsNow[i], 0)).toVar(`airNrSize${i}`);
          // Some looks a round, their texels asked for together, so that the card waits once for all of them; and every second look asks the widest
          // map for the next one too, since what stands before a finer map begins is far off and its edge many looks wide.
          Loop({ start: 0, end: int(nearLight.z).div(SHAFT_LOOKS), type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
            const looks = Array.from({ length: SHAFT_LOOKS }, (_, n) => {
              const f = float(k.mul(SHAFT_LOOKS).add(n)).toVar();
              const a = tent(fract(f.mul(0.7548777).add(0.5))).toVar();
              const b = tent(fract(f.mul(0.5698403).add(0.5))).toVar();
              const way = mix(from, to, f.add(0.5).div(nearLight.z)).toVar();
              return (m: typeof widest): Any => m.along.add(m.aside.mul(a)).add(m.high.mul(b)).mul(way).add(m.eye).toVar();
            });
            const places = looks.map((placed) => placed({ along, aside, high, eye }));
            const texels = places.map((p) => float(mapsNow[i].load(ivec2(floor(vec2(p.x, float(1).sub(p.y)).mul(size))))).toVar());
            const clear = i < 2 ? looks.filter((_, n) => n % 2 === 0).map((placed) => nothingBefore(i, placed(widest)).toVar()) : [];
            places.forEach((p, n) => {
              const said = select(p.z.sub(texels[n]).mul(nearLight.w).greaterThanEqual(0), float(1), float(0));
              sum.addAssign(i < 2 ? said.mul(clear[n >> 1]) : select(holds(p, vec3(0)), said, float(1)));
            });
          });
          open.assign(0);
        };
        if (i < 2) If(holds(q, reach), ask);
        else ask();
      });
    }
    const keep = mapsKeep(mid);
    const cell = t.keepShadeNode(storageTexture3D(shaftPictures.shade, ivec3(int(ix), int(iy), int(iz)), vec4(mix(float(1), sum.div(nearLight.z), keep), 0, 0, 1)));
    cell.toWriteOnly();
    cell.toStack();
  })().compute(SHAFTS.cols * SHAFTS.rows * SHAFTS.slices, [64]);
  // How much shade stands round about a place, on two grids that stand in the world (`SHAFT_ROUND`), one over the other in one picture. What
  // each cell sees itself first: the share of its looks the maps let the sun through to, and the share of them the maps could speak for.
  const { across, high, looks: roundLooks } = SHAFT_ROUND;
  const roundCell = (): { ix: Any; iy: Any; iz: Any; own: Any; wide: Any } => {
    const layer = uint(across * high);
    const at = instanceIndex.mod(layer);
    const iz = instanceIndex.div(layer).add(uint(paged.y));
    return { ix: at.mod(uint(across)), iy: at.div(uint(across)), iz, own: iz.mod(uint(across)), wide: iz.greaterThanEqual(uint(across)) };
  };
  const keepRound = (into: Storage3DTexture, c: { ix: Any; iy: Any; iz: Any }, v: Any): void => {
    const cell = storageTexture3D(into, ivec3(int(c.ix), int(c.iy), int(c.iz)), v);
    cell.toWriteOnly();
    cell.toStack();
  };
  const shaftLooks = Fn(() => {
    const c = roundCell();
    const g = select(c.wide, rounds[1], rounds[0]).toVar('airNrGrid');
    const corner = vec3(float(c.ix).sub(across / 2), float(c.iy).sub(high / 2), float(c.own).sub(across / 2)).mul(g.w).add(g.xyz).toVar('airNrCorner');
    const sum = float(0).toVar('airNrSum');
    const known = float(0).toVar('airNrKnown');
    Loop({ start: 0, end: roundLooks, type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
      const f = float(k);
      const o = corner.add(vec3(fract(f.mul(0.8191725).add(0.5)), fract(f.mul(0.6710436).add(0.5)), fract(f.mul(0.5497005).add(0.5))).mul(g.w));
      const told = throughMaps(o);
      const spoke = float(1).sub(float(told.open)).toVar('airNrSpoke');
      sum.addAssign(told.said.mul(spoke));
      known.addAssign(spoke);
    });
    keepRound(shaftPictures.looks, c, vec4(sum.div(roundLooks), known.div(roundLooks), 0, 1));
  })().compute(across * high * across * 2, [64]);
  // Then each cell's mean with its neighbours', in eight filtered reads: the three cells each way weigh all but alike. What no map could
  // speak for has no say in it; where nothing round about is known, no shade is: a fiftieth of a cell in the sun is added to both sides of the
  // share, which moves a known one by next to nothing and is all there is where none is.
  const shaftRound = Fn(() => {
    const c = roundCell();
    const base = select(c.wide, float(across), float(0)).toVar('airNrBase');
    const sum = vec2(0).toVar('airNrBoth');
    for (const [x, y, z] of ROUND_READS) {
      const at = vec3(
        clamp(float(c.ix).add(0.5 + x), 0.5, across - 0.5).div(across),
        clamp(float(c.iy).add(0.5 + y), 0.5, high - 0.5).div(high),
        clamp(float(c.own).add(0.5 + z), 0.5, across - 0.5).add(base).div(across * 2),
      );
      sum.addAssign(vec4(texture3D(shaftPictures.looks, at).level(0)).xy.div(ROUND_READS.length));
    }
    keepRound(shaftPictures.round, c, vec4(sum.x.add(0.02).div(sum.y.add(0.02)), 0, 0, 1));
  })().compute(across * high * across * 2, [64]);
  /**
   * How much of the sun comes to what is round a place `o` metres off the camera: the fine grid's word, and toward its edge the wide one's. The
   * one goes over into the other between 0.65 and 0.85 of the way to the fine grid's edge, short of its last cells, whose neighbours are none.
   */
  const sunAbout = (o: Any): Any => {
    const half = vec3(across / 2, high / 2, across / 2);
    const place = (i: number): Any => o.sub(rounds[i].xyz).div(rounds[i].w).toVar(`airNrPlace${i}`);
    const told = (p: Any, i: number): Any => {
      const q = p.add(half);
      return float(texture3D(shaftPictures.round, vec3(clamp(q.x, 0.5, across - 0.5).div(across), clamp(q.y, 0.5, high - 0.5).div(high), clamp(q.z, 0.5, across - 0.5).add(i * across).div(across * 2))).level(0).x);
    };
    const p = place(0);
    const out = abs(p).div(half).toVar('airNrOut');
    const wide = smoothstep(0.65, 0.85, max(out.x, max(out.y, out.z))).toVar('airNrWide');
    const o0 = told(p, 0).toVar('airNrAbout');
    If(wide.greaterThan(0), () => {
      o0.assign(mix(o0, told(place(1), 1), wide));
    });
    return o0;
  };
  /**
   * Each of the shafts' fine columns summed from the camera outward over the near slices and then the far ones: `hazeSum`'s own work where
   * the shafts stand. Every slice takes the far cells' light at its own place, clouds' shade, land's and the murk in it; a near one takes
   * out of that what the maps say does not come straight from the first sun, and puts on what the strength asks for where shade stands about.
   *
   * With murk the cells' light is for each unit of the clear air and the murk together, and the sums are `hazeSum`'s: the murk's thickness
   * comes with the cell, told for the length of the far slices it is read between and laid out over the slice's own. The maps' shade is
   * kept out of the beam that comes down through the murk to it (`murk.lit`), not out of what that beam gave back on its way, which comes
   * from all round and gets behind a trunk.
   */
  const shaftSum = Fn(() => {
    const cols = uint(nearCell.x);
    const ix = instanceIndex.mod(cols);
    const iy = instanceIndex.div(cols);
    const d = wayAt(ix, iy);
    const at = vec2(float(ix).add(0.5).div(nearCell.x), float(iy).add(0.5).div(nearCell.y)).toVar('airNrAt');
    const c = d.dot(sunDir).toVar('airNrCos');
    const L = vec3(0).toVar('airHzL');
    const gone = vec3(0).toVar('airHzGone');
    const Tr = vec3(1).toVar('airHzT');
    const from = float(0).toVar('airNrFrom');
    const murky = murk.on().toVar('airHzMurky');
    const by = float(1).toVar('airHzBy');
    const alone = vec3(0).toVar('airHzAlone');
    const sent = sentWriter(t.thin, { x: ix, y: iy }, near.x);
    Loop({ start: 0, end: int(near.x.add(near.y)), type: 'int', condition: '<' }, ({ i }: Any) => {
      const isNear = float(i).lessThan(near.x.sub(0.5));
      // A near slice with a sun to throw a shade in it: the only one that asks the maps' answers.
      const shaded = isNear.and(nearLight.y.greaterThan(0));
      const to = sliceEnd(float(i)).toVar('airNrTo');
      const mid = from.add(to).mul(0.5).toVar('airNrMid');
      const dt = to.sub(from).div(1000).toVar('airHDt');
      // The first sun's light come through the air to the slice, and what of it the clear air there sends straight on.
      const light = vec3(0).toVar('airNrIn');
      const beam = vec3(0).toVar('airNrBeam');
      // And what haze there would send of it for each unit a km: the strength is laid on as haze, white and most toward the sun, for more
      // of the clean air's own light, blue all round, would pour blue into every shade of a world one sees far on.
      const hazy = vec3(0).toVar('airNrHazy');
      const sine = float(0).toVar('airNrSine');
      // The air at the slice's own middle stands for all of it: the longest, the last, is a kilometre or so long, over which the air hardly thins.
      const tm = mid.div(1000).toVar('airHTm');
      const { p, rr, h, m, dS, sigma } = airAlong(d, tm);
      const depth = sigma.mul(dt).toVar('airHzDeep');
      If(shaded, () => {
        const sR = rayS.mul(m.x).toVar('airHSR');
        const sM = mieTint.mul(mieS.mul(m.y)).toVar('airHSM');
        const sS = smokeS.mul(dS).toVar('airHSS');
        sine.assign(p.dot(sunDir).div(rr));
        light.assign(sunAir.mul(shade1(d.mul(tm))).mul(throughAt(h, sine)).mul(storeK));
        beam.assign(light.mul(dt).mul(sR.mul(rayleighPhase(c)).add(sM.mul(miePhase(c))).add(sS.mul(smokePhase(c)))));
        hazy.assign(light.mul(dt).mul(mieTint).mul(m.y).mul(miePhase(c)));
      });
      // Where the slice stands among the far cells' own, a float from the first one's middle; and those two pages read there.
      const s = farAt(mid).toVar('airNrS');
      const cell = cellsAt(at, farPage(s, 0)).toVar('airHzCell');
      const under = throughCells(at, farPage(s, 1)).toVar('airNrUnder');
      // The murk's thickness there: what the cells between which it is read hold, by their own length (the first runs from the camera).
      const own = float(0).toVar('airHzOwn');
      // A cell's light is kept as it comes out of the whole of that cell, dimmed by the cell's own air. A slice is another length, so what
      // the cell takes is given back (`given`) and what the slice takes is taken (`left`): without it a short slice's light, dimmed again
      // by every slice before it, comes out too dark. Clear air alone is too thin for it to be seen, and goes without.
      const given = vec3(1).toVar('airNrGiven');
      const left = vec3(1).toVar('airNrLeft');
      If(murky, () => {
        const long = select(s.lessThan(1), s.mul(1.75).add(0.25), s.mul(2)).div(hz.z.mul(hz.z)).mul(reachKm);
        const held = cell.a.div(MURK_STORE).toVar('airNrHeld');
        const share = to.sub(from).div(1000).div(long).toVar('airNrShare');
        own.assign(held.mul(share));
        given.assign(outOf(depth.div(share).add(held)));
        left.assign(outOf(depth.add(own)));
      });
      const lit = cell.rgb.div(given).mul(depth.add(own)).toVar('airNrLit');
      const less = under.rgb.mul(depth).toVar('airHzLess');
      alone.addAssign(Tr.mul(cell.rgb.add(under.rgb)).mul(depth));
      If(shaded, () => {
        const sun = under.a.mul(nearLight.y).toVar('airNrSun');
        const n = float(t.keepShadeNode(texture3DLoad(shaftPictures.shade, ivec3(int(ix), int(iy), i))).x).toVar('airNrN');
        const keep = mapsKeep(mid).toVar('airNrKeep');
        const about = sunAbout(d.mul(mid)).toVar('airNrRoundIt');
        // Where the maps' word is let go, the light put on stays whole or goes out with it, as `HAZE_RAYS.far` says.
        // (Each worked whole and the slider laid between the two answers: mixed any earlier, the one's loss is the other's gain at the middle.)
        const o = mix(float(1), about, keep).toVar('airNrO');
        const laid = (all: Any, shaded: Any): Any => mix(putOn(all, o, own.div(dt)), putOn(shaded, about, own.div(dt)), nearFrom.z);
        const put = hazy.mul(laid(n, max(n.sub(1).add(keep), 0))).toVar('airNrPut');
        If(own.greaterThan(0), () => {
          const here = murk.stretch(d, mid, sunCam.w.add(d.y.mul(mid)), to.sub(from));
          const q = murk.lit(here, sine, mieG);
          beam.addAssign(light.mul(mieTint).mul(own).mul(miePhase(c)).mul(q.beam));
        });
        const took = min(beam.mul(sun).mul(float(1).sub(n)), lit).toVar('airNrTook');
        lit.assign(max(lit.sub(took).add(put.mul(sun)), vec3(0)));
        less.addAssign(took.sub(put.mul(sun)));
        // For the thin rays: what this slice would send for each km of it with all of the sun, and the share of the sun it was given.
        If(sent.on, () => {
          sent.keep(i, Tr.mul(by).mul(left).mul(beam.add(hazy.mul(laid(float(1), float(1))))).mul(sun).mul(gain).div(dt), n, dt);
        });
      });
      L.addAssign(Tr.mul(by).mul(lit).mul(left));
      gone.addAssign(Tr.mul(less));
      Tr.mulAssign(exp(depth.negate()));
      by.mulAssign(exp(own.negate()));
      from.assign(to);
      keepSlice(ix, iy, i, L, Tr, by);
    });
    If(murky, () => {
      gone.assign(alone.mul(by).sub(L));
    });
    keepFlat(ix, iy, gone, by);
  })().compute(SHAFTS.cols * SHAFTS.rows, [64]);

  // ---------------------------------------------------------------- the thin rays and the long ones (`thinRays.ts`, `longRays.ts`)
  /** The tangents of half the view across and up. */
  const halfView = nearCell.xy.mul(nearCell.zw).mul(0.5);
  const thin = fanCompute(t.thin, { maps: mapsNow, matrices: nearMaps, deeper: nearLight.w, begins: nearFrom, turn: camTurn, tan: halfView, slices: near.x, end: near.z, keep: mapsKeep, smoothly: (at) => smoothly(at, nearCell.xy) });
  /**
   * The long rays' compute over the heights of one land. What a piece of the air sends is `shaftSum`'s and `hazeLight`'s own rule, for the sun
   * asked for alone (`second`), the other's light among all the rest.
   */
  const long = (words: LandWords): Any =>
    longCompute(t.long, {
      words,
      turn: camTurn,
      tan: halfView,
      eye: sunCam,
      much: { strength: rays.x, first: whose.x, second: rays.w },
      air: (d, tm, dt, second, beside) => {
        const { p, rr, h, m, dS, sigma } = airAlong(d, tm, 'longAir');
        const hm = tm.mul(1000).toVar('longHm');
        const sR = rayS.mul(m.x).mul(dt).toVar('longSR');
        const sM = mieTint.mul(mieS.mul(m.y)).mul(dt).toVar('longSM');
        const sS = smokeS.mul(dS).mul(dt).toVar('longSS');
        const all = sR.add(sM).add(sS).toVar('longAll');
        const depth = sigma.mul(dt).toVar('longDeep');
        const below = glowAt(h).mul(storeK).toVar('longBelow');
        /** What comes to the piece of one sun, straight and from all round, and that sun's angles there. */
        const of = (dir: Any, top: Any, tag: string): { light: Any; round: Any; haze: Any; sine: Any; own: Any } => {
          const c = d.dot(dir).toVar(`longCos${tag}`);
          const sine = p.dot(dir).div(rr).toVar(`longSine${tag}`);
          const haze = miePhase(c).toVar(`longHaze${tag}`);
          return { light: top.mul(throughAt(h, sine)).toVar(`longLight${tag}`), round: top.mul(roundAt(h, sine)).toVar(`longRound${tag}`), haze, sine, own: sR.mul(rayleighPhase(c)).add(sM.mul(haze)).add(sS.mul(smokePhase(c))) };
        };
        const v = d.mul(tm).toVar('longV');
        const tops = [sunAir.mul(shade1(v)).mul(storeK).toVar('longTop1'), sun2Air.mul(shade2(v)).mul(storeK).toVar('longTop2')];
        const mine = of(select(second, sun2Dir, sunDir).toVar('longDir'), select(second, tops[1], tops[0]).toVar('longTopA'), '');
        const beam = mine.light.mul(mine.own).toVar('longBeam');
        const rest = mine.round.add(below).mul(all).toVar('longRest');
        // The other sun's, where the world has one: as much of what comes straight as the haze's own cells were given.
        const two = pages.greaterThan(2.5).toVar('longTwo');
        const others = { light: vec3(0).toVar('longOtherLight'), round: vec3(0).toVar('longOtherRound'), haze: float(0).toVar('longOtherHaze'), sine: float(0).toVar('longOtherSine') };
        If(two, () => {
          const other = of(select(second, sunDir, sun2Dir).toVar('longDirB'), select(second, tops[0], tops[1]).toVar('longTopB'), 'B');
          others.light.assign(other.light.mul(beside));
          others.round.assign(other.round);
          others.haze.assign(other.haze);
          others.sine.assign(other.sine);
          rest.addAssign(others.light.mul(other.own).add(others.round.mul(all)));
        });
        If(murk.on(), () => {
          const here = murk.stretch(d, hm, sunCam.w.add(d.y.mul(hm)).toVar('longHeight'), dt.mul(1000));
          const own = here.thick.mul(dt).toVar('longOwn');
          If(own.greaterThan(0), () => {
            const tint = mieTint.mul(own).toVar('longTint');
            const q = murk.lit(here, mine.sine, mieG);
            beam.addAssign(mine.light.mul(tint).mul(mine.haze.mul(q.beam).add(q.back)));
            rest.addAssign(mine.round.mul(q.round).add(below).mul(tint));
            depth.addAssign(own);
            If(two, () => {
              const q2 = murk.lit(here, others.sine, mieG);
              rest.addAssign(others.light.mul(others.haze.mul(q2.beam).add(q2.back)).add(others.round.mul(q2.round)).mul(tint));
            });
          });
        });
        return { beam, rest, sent: outOf(depth).mul(gain) };
      },
      hue: (d, km) => {
        const { sigma } = airAlong(d, km.mul(0.5), 'longHue');
        const left = exp(sigma.mul(km).negate()).toVar('longLeft');
        return left.mul(3).div(max(left.x.add(left.y).add(left.z), 1e-9));
      },
      cloud: (d, off) => {
        const through = float(1).toVar('longCloud');
        If(whose.z.greaterThan(0), () => {
          through.assign(float(1).sub(whose.z.mul(float(1).sub(float(cloudAlone(sunCam.xyz.add(d.mul(off)), sunCam.w.add(d.y.mul(off))))))));
        });
        return through;
      },
      given: (at, mid, second) => throughCells(at, farPage(farAt(mid), select(second, float(2), float(1)))).a,
      laid: (at, slice) => t.keepVolumeNode(texture3D(t.volumeNow, vec3(at, near.x.add(float(slice)).add(0.5).div(near.x.add(near.y))))).level(0),
    });

  // ---------------------------------------------------------------- the readers
  const camR = (): Any => bottom.add(max(heightKm, 0.001));
  // The volume's columns, rows and slices as it stands, the shafts' or the cells' own, and where its first slice ends.
  const volumeSize = live(U.volumeSize);
  /** The way of the shafts' volume or the haze's own: the one this program is built for (`AirAsk.shafts`), or whichever stands where it serves both. */
  const either = (shafts: boolean | undefined, fine: () => Any, plain: () => Any): Any => {
    if (shafts !== undefined) return shafts ? fine() : plain();
    return select(near.x.greaterThan(0.5), fine(), plain());
  };
  /**
   * Where `distanceM` metres along a ray stand in the volume's depth, 0 to 1: the slices by whichever rule laid them, and between two of them
   * by the distance itself, for the light a stretch of even air adds goes by its length.
   */
  const deepAt = (distanceM: Any, shafts?: boolean): Any => {
    const fine = (): Any => {
      const far = near.y.mul(sqrt(clamp(distanceM.sub(near.z).div(float(HAZE_REACH_M).sub(near.z)), 0, 1)));
      return near.x.sub(1).mul(clamp(log(max(distanceM, SHAFT_FROM_M).div(SHAFT_FROM_M)).div(near.w), 0, 1)).add(far);
    };
    const plain = (): Any => {
      const s = max(sqrt(clamp(distanceM.div(HAZE_REACH_M), 0, 1)).mul(hz.z).sub(0.5), 0).toVar();
      const i = floor(s).toVar();
      const f = s.sub(i);
      return i.add(f.mul(i.mul(2).add(1).add(f)).div(i.mul(2).add(2)));
    };
    return either(shafts, fine, plain).add(0.5).div(volumeSize.z).toVar();
  };
  /**
   * What the screen reads at `at` of a picture as wide and high as the volume: smoothly while the shafts' finer cells are laid, whose light and
   * shade lie close together; straight from cell to cell without them (Low, "God rays" off, Shadows off). A program that serves both pays a
   * little for the smooth way even while it goes the straight one, so the dearest of them is built twice (`AirAsk`).
   */
  const screenRead = (at: Any, one: (at: Any) => Any, shafts?: boolean): Any => either(shafts, () => smoothly(at, volumeSize.xy)(one), () => vec4(one(at)));
  const thinTo = thinReader(t.thin);
  const longTo = longReader(t.long);
  const reads: GraphReads = {
    skyRadiance(dir: Any): Any {
      const d = normalize(dir);
      const r = camR();
      const dip = dipOf(r);
      const cx = view.z;
      const cz = view.w;
      const xp = d.x.mul(cx).add(d.z.mul(cz));
      const zp = d.x.mul(cz).negate().add(d.z.mul(cx));
      const az = abs(atan(zp, xp));
      const el = asin(clamp(d.y, -1, 1));
      const fromH = el.add(dip);
      const ya = float(0.5).sub(sqrt(clamp(fromH.div(dip.add(PI / 2)), 0, 1)).mul(0.5));
      const yb = float(0.5).add(sqrt(clamp(fromH.negate().div(max(float(PI / 2).sub(dip), 1e-6)), 0, 1)).mul(0.5));
      const y = select(fromH.greaterThanEqual(0), ya, yb);
      const x = sqrt(clamp(az.div(PI), 0, 1));
      return texture(T.sv, vec2(unitToTexel(x, SW), unitToTexel(y, SH))).level(0).rgb.div(storeK);
    },
    transmittanceToSpace(dir: Any): Any {
      const d = normalize(dir);
      return transmittanceTo(camR(), d.y);
    },
    hazeAt(ndc: Any, distanceM: Any, shafts?: boolean): Any {
      const w = deepAt(distanceM, shafts);
      const at = vec2(ndc.x.mul(0.5).add(0.5), ndc.y.mul(0.5).add(0.5)).toVar();
      // Over the volume standing now, kept with the others (a volume made again reaches this node too, `swapVolumes`).
      const h = screenRead(at, (q) => t.keepVolumeNode(texture3D(t.volumeNow, vec3(q, w))).level(0), shafts).toVar();
      // Nearer than the first slice's end only as much of that slice as lies before the place.
      const first = clamp(distanceM.div(volumeSize.w), 0, 1).toVar();
      return vec4(h.rgb.mul(first).div(storeK), mix(float(1), h.a, first));
    },
    skyShade(ndc: Any, shafts?: boolean): Any {
      const at = vec2(ndc.x.mul(0.5).add(0.5), ndc.y.mul(0.5).add(0.5)).toVar();
      const f = screenRead(at, (q) => t.keepFlatNode(texture(t.flatNow, q)).level(0), shafts).toVar();
      return vec4(f.rgb.div(storeK), f.a);
    },
    raysTo(way: Any, distanceM: Any, name: string): Any {
      return vec3(thinTo(way, distanceM, name)).add(vec3(longTo(way, distanceM, name)));
    },
    // Pass 3, wave 1 (maker V): the clouds' light reads the two slow tables at each sample's own height (held inside the air).
    transmittanceAt(heightKm: Any, mu: Any): Any {
      return transmittanceTo(bottom.add(clamp(heightKm, 0.001, top.sub(bottom).sub(0.001))), clamp(mu, -1, 1));
    },
    multiScatterAt(heightKm: Any, muS: Any): Any {
      return psiAt(bottom.add(clamp(heightKm, 0.001, top.sub(bottom).sub(0.001))), clamp(muS, -1, 1));
    },
  };

  // (the sky round's fixer) the star's light on the moons and planets and the occluder's ring, read by their cards and the dome alone
  const nodes: AirNodes = { sunDir, sun2Dir, moonDir, sunTop, sun2Top, moonTop, sunRadius: sunRadius.x, heightKm, gain, overcast: view.y, bodyTop: live(U.bodyTop), ringDir: live(U.ringDir), ringTop: live(U.ringTop) };
  return { transmittance: tMat, multiScatter: msMat, skyView: svMat, hazeLight, hazeSum, shafts: { shade: shaftShade, looks: shaftLooks, round: shaftRound, sum: shaftSum }, thin, long, nodes, reads };
}

/**
 * The air's tables, made once a session on WebGPU and put in `AIR.tables`, following `record` (the twin's blended
 * record, read by reference). Answers the same tables on a second call.
 */
export function makeAirTables(renderer: THREE.WebGLRenderer, record: AirRecord): AirTables & { follow(record: AirRecord): void; warm(camera: THREE.PerspectiveCamera): Promise<void>; bench(n?: number): Promise<Record<string, number>> } {
  const have = AIR.tables as (Tables | null);
  if (have) {
    have.follow(record);
    return have;
  }
  const t = new Tables(renderer as Any, record);
  AIR.tables = t;
  return t;
}

/** How many numbers a record carries, for the report (and a check that the uniforms' packing covers them). */
export const RECORD_PACKED = AIR_FIELD_COUNT;
