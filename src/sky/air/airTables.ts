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
import { NodeMaterial, Storage3DTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { chainMaterial, chainMesh } from '../../core/gpu/gpuChain.ts';
import { FX_CAMERA } from '../../core/fx/pass.ts';
import { AIR, AIR_SIZES, AIR_UNITS, HAZE_REACH_M, HAZE_SIZES, HAZE_SUB, HAZE_TIER, type AirNode, type AirNodes, type AirTables, type HazeTier } from './airApi.ts';
import { DIFFUSIVITY, GLOW_PHASE, SMOKE_STEPS } from '../look/airProfile.js';
import { AIR_FIELD_COUNT, F, copyRecord, newAirRecord, recordMoved, recordWords, type AirRecord } from './airParams.ts';
// (the sky round, maker L, F) an eclipse's shadow at each sample of the air (`skyShade.ts`' card record, `gpu`)
import { SKY_MOTION } from '../system/skyMotion.ts';
import { SHADE_AIR } from '../system/skyShade.ts';
// How much of the sun reaches a sample of the haze (`sunReach`, the one answer everything lit takes), and the clouds' frame it is asked in.
import { SUN_IN, SUN_U } from '../clouds/cloudSun.ts';
import { sunReach } from '../../core/gpu/sunReach.ts';
import { HeldNodes, rebindTextures, type RebindWords } from '../../core/gpu/swapTexture.ts';
import { GPU } from '../../core/gpuSwitch.ts';
import { COMPUTE_MARKS, markComputes } from '../../core/gpu/bindingCensus.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Loop, abs, acos, asin, atan, clamp, cos, exp, float, instanceIndex, int, ivec3, max, min, normalize, renderGroup, select, sin, sqrt, storageTexture3D, texture, texture3D, texture3DLoad, uint, uniform, uv, vec2, vec3, vec4 } = TSL as Any;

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

/** A volume of `w` columns, `h` rows and `d` slices, called `name`: half floats, filtered, clamped at every edge, no mips. */
function newVolume(w: number, h: number, d: number, name: string): Storage3DTexture {
  const vol = new Storage3DTexture(w, h, d);
  vol.type = THREE.HalfFloatType;
  vol.format = THREE.RGBAFormat;
  vol.minFilter = vol.magFilter = THREE.LinearFilter;
  vol.wrapS = vol.wrapT = (vol as Any).wrapR = THREE.ClampToEdgeWrapping;
  vol.generateMipmaps = false;
  vol.name = name;
  return vol;
}

const PI = Math.PI;
const GOLDEN = PI * (3 - Math.sqrt(5));

/**
 * The air's tables, made once a session on WebGPU (`makeAirTables`): its uniform objects (written in place), its four
 * targets, its six graphs, and the record it last drew the slow tables from.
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
   * Pass 2, wave 4b (maker B) and the fix round, merged: the factor the sky view and the haze's light are stored at (x; y
   * spare), a power of two, `AIR_STORE` by day and on a moonlit night, more on a darker one (`storeInto`): a moonlit night's
   * sky in the scene's units is about 1e-7, under a half float's smallest normal (6e-5), so the night's sky view held two bits
   * and the sky round the moon drew as stepped rings (the measure of pass 2, wave 3); stored times 2^k it keeps its ten, and
   * every reader divides it back out, so by day nothing moves by a bit.
   */
  private readonly uStore = new THREE.Vector2(AIR_STORE, 0);
  /**
   * Row 24a's item 8: the haze's camera in the clouds' shadow's frame (`cloudSun.ts`): its place less the clouds' camera (metres, a frame's
   * move at most), and its world height.
   */
  private readonly uCloudCam = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** The frame camera's turn alone (no place: nothing measured from the world's middle reaches the card), and its projection's inverse. */
  private readonly camTurn = new THREE.Matrix4();
  private readonly projInv = new THREE.Matrix4();
  /**
   * The haze volume's columns, rows and slices (numbers, so another size builds no program), and the camera's own height over the datum
   * in km (`AIR.frame.trueHeightKm`: below the datum too, never held).
   */
  private readonly uHaze = new THREE.Vector4(1.5, 1.5, 1.5, 0.5);
  /** The quality tier the volume stands at (`HAZE_SIZES`). */
  private hazeTier: HazeTier = HAZE_TIER.name;
  private readonly zero = new THREE.Vector3(0, 0, 0);
  private readonly one = new THREE.Vector3(1, 1, 1);

  private readonly tTarget: THREE.RenderTarget;
  private readonly msTarget: THREE.RenderTarget;
  private readonly svTarget: THREE.RenderTarget;
  private volume: Storage3DTexture;
  /** Each cell's own light (`cellLight`), of the volume's size: written and read inside the haze's two computes alone. */
  private cells: Storage3DTexture;
  /**
   * Every node made over the haze volume (the compute's store, each reader's from `hazeAt`, the probe's), held weakly: a volume
   * made again at another size is handed to each (`swapVolumes`), so a program built over the old one reads the new one. The refs
   * of nodes gone are swept as nodes are added (`HeldNodes`), so the set never grows with the builds of a session.
   */
  private readonly volumeNodes = new HeldNodes();
  /** The two nodes over the cells' light, handed a new volume the same way. */
  private readonly cellNodes = new HeldNodes();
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
    const vol = newVolume(size.width, size.height, size.depth, 'air-haze');
    this.volume = vol;
    this.cells = newVolume(size.width, size.height, size.depth, 'air-haze-cells');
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
    // Marked, so the frame report times the haze volume's computes apart. Marked, not named: a name is written into the program
    // (`bindingCensus.ts`), a mark is kept beside it.
    markComputes(this.hazeNodes, COMPUTE_MARKS.haze);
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

  /** The same for a node over the cells' own light. */
  keepCellNode<N>(node: N): N {
    return this.cellNodes.keep(node);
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

  hazeAt(ndc: AirNode, distanceM: AirNode): AirNode {
    return this.reads.hazeAt(ndc, distanceM);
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
    // The quality moved (a menu's): the volumes made again before the computes write them and the scene's passes read the haze's.
    if (this.hazeTier !== HAZE_TIER.name) this.sizeHaze(HAZE_TIER.name);
    // Row 24a's item 8: the camera against the clouds' shadow's own (the clouds' last frame's).
    const cw = camera.matrixWorld.elements;
    // (Both places in doubles: the clouds' camera is kept in SUN_IN, never handed to the card.)
    this.uCloudCam.x = cw[12] - SUN_IN[0];
    this.uCloudCam.y = cw[13] - SUN_IN[1];
    this.uCloudCam.z = cw[14] - SUN_IN[2];
    this.uCloudCam.w = cw[13];
    const prev = r.getRenderTarget();
    try {
      r.setRenderTarget(this.svTarget);
      r.render(this.svMesh, FX_CAMERA);
    } finally {
      r.setRenderTarget(prev);
    }
    r.compute(this.hazeNodes);
    this.ready = true;
  }

  /** The haze at a quality tier's size: the computes' numbers, how many cells and columns they run, and the volumes made again. */
  private sizeHaze(tier: HazeTier): void {
    const s = HAZE_SIZES[tier];
    this.hazeTier = tier;
    const g = this.uHaze;
    g.x = s.width;
    g.y = s.height;
    g.z = s.depth;
    this.swapVolumes(s.width, s.height, s.depth);
    this.hazeLight.count = s.width * s.height * s.depth;
    this.hazeSum.count = s.width * s.height;
  }

  /**
   * The haze volume and its cells' light made again at `w` by `h` by `d`: a new texture each, every node over the old one handed it,
   * every bind group three lists as holding the old one made again over it, but for a group with a binding a page resize has
   * emptied, which takes the new texture and is left for three to make (`swapTexture.ts`, which says why, and why three's
   * own resize left a draw binding the destroyed one), and only then the old one let go. Three's `Storage3DTexture.setSize`
   * destroyed the volume in place, and the sea's classic material, which three refreshes only in part, kept drawing with it.
   */
  private swapVolumes(w: number, h: number, d: number): void {
    const old = [this.volume, this.cells];
    const vol = newVolume(w, h, d, 'air-haze');
    const cells = newVolume(w, h, d, 'air-haze-cells');
    this.volume = vol;
    this.haze = vol;
    this.cells = cells;
    this.volumeNodes.setAll(vol);
    this.cellNodes.setAll(cells);
    const rebound = rebindTextures(this.renderer, old, () => [vol, cells]);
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
    if (typeof r.compileComputeAsync === 'function') jobs.push(Promise.resolve(r.compileComputeAsync(this.hazeNodes)).catch(() => {}));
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
  private hazeProbe: { tier: HazeTier; target: THREE.RenderTarget; mesh: THREE.Mesh } | null = null;

  /**
   * The haze volume read back as floats (the proof's: held against the twin's direct sums along each texel's ray), with the camera
   * turn, the projection's inverse and the frame's lights it was computed with. Its slices are laid one under another in a float
   * target, each texel fetched at its centre, so texel (x, y, slice) is row `slice · height + y` of the copy as `uv()` counts it.
   * Its one draw is made the first time it is asked at a size (`compileAsync` before it draws, so no frame meets it unbuilt) and
   * never in play. The march it reads starts at `trueHeightKm`, the camera's own height (below the datum too, never held), and runs
   * past the planet's sphere to each slice's own distance, a sample under the sphere taken at the sphere (the twin's
   * `viewRadiance(..., pastGround = true)` from `bottom + trueHeightKm`).
   */
  async readHaze(): Promise<{ record: number[]; camTurn: number[]; projInv: number[]; view: number[]; trueHeightKm: number; sun: number[]; sun2: number[]; moon: number[]; sunTop: number[]; sun2Top: number[]; moonTop: number[]; gain: number[]; store: number; width: number; height: number; depth: number; volume: Float32Array }> {
    const r = this.renderer;
    const { width: W, height: H, depth: D } = HAZE_SIZES[this.hazeTier];
    if (this.hazeProbe && this.hazeProbe.tier !== this.hazeTier) {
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
      this.hazeProbe = { tier: this.hazeTier, target, mesh };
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
    return { ...words, store: this.uStore.x, width: W, height: H, depth: D, volume };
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
      for (let i = 0; i < n; i++) r.compute(this.hazeNodes);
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
      hazeRemade: this.lastSwap,
      rebuilds: this.rebuilds,
      lastRebuild: { frame: this.lastRebuildFrame, framesAgo: this.lastRebuildFrame < 0 ? null : this.frames - this.lastRebuildFrame, why: this.lastRebuildWhy },
      frames: this.frames,
      record: recordWords(this.built),
    };
  }

  /** The uniform objects, for the graphs (built once). */
  get u(): { u0: THREE.Vector4; u1: THREE.Vector4; u2: THREE.Vector4; u3: THREE.Vector4; u4: THREE.Vector4; u5: THREE.Vector3; u6: THREE.Vector4; u7: THREE.Vector4; u8: THREE.Vector4; view: THREE.Vector4; sun: THREE.Vector3; sun2: THREE.Vector3; moon: THREE.Vector3; sunTop: THREE.Vector3; sun2Top: THREE.Vector3; moonTop: THREE.Vector3; gain: THREE.Vector3; sunRadius: THREE.Vector2; store: THREE.Vector2; camTurn: THREE.Matrix4; projInv: THREE.Matrix4; volume: Storage3DTexture; cells: Storage3DTexture; shade: THREE.Vector4[]; sunAir: THREE.Vector3; sun2Air: THREE.Vector3; bodyTop: THREE.Vector3; ringDir: THREE.Vector4; ringTop: THREE.Vector4; cloudCam: THREE.Vector4; haze: THREE.Vector4 } {
    return { u0: this.u0, u1: this.u1, u2: this.u2, u3: this.u3, u4: this.u4, u5: this.u5, u6: this.u6, u7: this.u7, u8: this.u8, view: this.uView, sun: this.uSun, sun2: this.uSun2, moon: this.uMoon, sunTop: this.uSunTop, sun2Top: this.uSun2Top, moonTop: this.uMoonTop, gain: this.uGain, sunRadius: this.uSunRadius, store: this.uStore, camTurn: this.camTurn, projInv: this.projInv, volume: this.volume, cells: this.cells, shade: this.uShade, sunAir: this.uSunAir, sun2Air: this.uSun2Air, bodyTop: this.uBodyTop, ringDir: this.uRingDir, ringTop: this.uRingTop, cloudCam: this.uCloudCam, haze: this.uHaze };
  }

  /** The targets' textures, for the graphs. */
  get targets(): { t: THREE.Texture; ms: THREE.Texture; sv: THREE.Texture } {
    return { t: this.tTarget.texture, ms: this.msTarget.texture, sv: this.svTarget.texture };
  }
}

interface GraphReads {
  skyRadiance(dir: AirNode): AirNode;
  transmittanceToSpace(dir: AirNode): AirNode;
  hazeAt(ndc: AirNode, distanceM: AirNode): AirNode;
  // Pass 3, wave 1 (maker V): the transmittance and the multiple scattering at any height (km over the surface).
  transmittanceAt(heightKm: AirNode, mu: AirNode): AirNode;
  multiScatterAt(heightKm: AirNode, muS: AirNode): AirNode;
}

/** The node graphs: the three drawn tables, the haze's two computes and the readers, over the tables' uniform objects and targets. */
function makeGraphs(t: Tables): { transmittance: NodeMaterial; multiScatter: NodeMaterial; skyView: NodeMaterial; hazeLight: Any; hazeSum: Any; nodes: AirNodes; reads: GraphReads } {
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
  const storeK = live(U.store).x;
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
  // Row 24a's item 8: the haze's camera in the clouds' shadow's frame, the clouds' light way, and how near a body's way must be to it.
  const cloudCam = live(U.cloudCam);
  const cloudLight = live(SUN_U.cs1).xyz;
  const CLOUD_LIGHT_SAME = 0.9995;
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
   */
  const airAlong = (d: Any, tm: Any): { p: Any; rr: Any; h: Any; m: Any; dS: Any; sigma: Any } => {
    const r = bottom.add(hz.w).toVar('airHzR');
    const p = vec3(d.x.mul(tm), r.add(d.y.mul(tm)), d.z.mul(tm)).toVar('airHP');
    const rr = p.length().toVar('airHR');
    // The height: the camera's own and what the ray has climbed since (its slope, and the planet's curve falling away under it as the
    // small term it is), no great length taken off another. A sample under the sphere is taken at the sphere straight over it.
    const h = clamp(hz.w.add(tm.mul(r.mul(d.y).mul(2).add(tm)).div(rr.add(r))), 0, airDeep).toVar('airHH');
    const m = densities(h).toVar('airHM');
    const dS = smokeAt(h).toVar('airHDS');
    const sigma = extinction(m).add(smokeE.mul(dS)).toVar('airHSig');
    return { p, rr, h, m, dS, sigma };
  };
  // The haze is worked in two programs. The lights' part, the dear one, is a thread a cell: the card works a cell's few looks side by
  // side with all the others', where one thread a column would take the whole depth's looks one after another and leave most of the
  // card idle. The sum down each column needs no picture but the cells' own light.
  /**
   * What cell (ix, iy, slice) adds to its ray's light, seen from where the slice begins, for each unit of its own optical depth: a
   * number the size of the sky's whatever the cell's thickness, where the light itself, a thin cell's share of a dark night, would
   * fall under a half float's smallest normal. Written times the frame's store.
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
    const L = vec3(0).toVar('airHcL');
    const depth = vec3(0).toVar('airHcDeep');
    Loop({ start: 0, end: HAZE_SUB, type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
      const tm = from.add(dt.mul(float(k).add(0.5))).toVar('airHTm');
      const { p, rr, h, m, dS, sigma } = airAlong(d, tm);
      const sR = rayS.mul(m.x).toVar('airHSR');
      const sM = mieTint.mul(mieS.mul(m.y)).toVar('airHSM');
      const sS = smokeS.mul(dS).toVar('airHSS');
      // The clouds' shade at the sample (metres off the clouds' camera, its world height), asked once a step, on the single-scattered
      // light of whichever body the clouds are lit by (the sun by day, the moon by night): air under a gap glows, under a deck it dims.
      const hm = tm.mul(1000).toVar('airHHm');
      const cs = float(sunReach({ offset: cloudCam.xyz.add(d.mul(hm)), height: cloudCam.w.add(d.y.mul(hm)) }).cloud).toVar('airHCs');
      const csSun = select(sunDir.dot(cloudLight).greaterThan(CLOUD_LIGHT_SAME), cs, float(1));
      const csMoon = select(moonDir.dot(cloudLight).greaterThan(CLOUD_LIGHT_SAME), cs, float(1));
      const muSun = p.dot(sunDir).div(rr).toVar('airHMu1');
      const muSun2 = p.dot(sun2Dir).div(rr).toVar('airHMu2');
      const muMoon = p.dot(moonDir).div(rr).toVar('airHMu3');
      const S = lightSum(sunAir.mul(shade1(d.mul(tm))), throughAt(h, muSun).mul(csSun), roundAt(h, muSun), d.dot(sunDir), sR, sM, sS)
        .add(lightSum(sun2Air.mul(shade2(d.mul(tm))), throughAt(h, muSun2), roundAt(h, muSun2), d.dot(sun2Dir), sR, sM, sS))
        .add(lightSum(moonTop, throughAt(h, muMoon).mul(csMoon), roundAt(h, muMoon), d.dot(moonDir), sR, sM, sS))
        .add(sR.add(sM).add(sS).mul(glowAt(h)));
      L.addAssign(exp(depth.negate()).mul(S).mul(stepIntegral(sigma, dt)));
      depth.addAssign(sigma.mul(dt));
    });
    const store = t.keepCellNode(storageTexture3D(U.cells, ivec3(int(ix), int(iy), int(iz)), vec4(min(L.div(max(depth, 1e-12)).mul(storeK), AIR_STORE_MOST), 1)));
    store.toWriteOnly();
    store.toStack();
  })().compute(U.haze.x * U.haze.y * U.haze.z, [64]);
  /** Each column's cells summed from the camera outward, each slice stored as it is passed: the light so far and what gets through. */
  const hazeSum = Fn(() => {
    const cols = uint(hz.x);
    const ix = instanceIndex.mod(cols);
    const iy = instanceIndex.div(cols);
    const d = cellWay(ix, iy);
    const L = vec3(0).toVar('airHzL');
    const Tr = vec3(1).toVar('airHzT');
    Loop({ start: 0, end: int(hz.z), type: 'int', condition: '<' }, ({ i }: Any) => {
      const { from, dt } = sliceSteps(i);
      const cell = vec3(t.keepCellNode(texture3DLoad(U.cells, ivec3(int(ix), int(iy), i))).rgb).toVar('airHzCell');
      const depth = vec3(0).toVar('airHzDeep');
      Loop({ start: 0, end: HAZE_SUB, type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
        const tm = from.add(dt.mul(float(k).add(0.5))).toVar('airHTm');
        const { sigma } = airAlong(d, tm);
        depth.addAssign(sigma.mul(dt));
      });
      L.addAssign(Tr.mul(cell).mul(depth));
      Tr.mulAssign(exp(depth.negate()));
      // The light as the cells hold it, times the frame's store as the sky view's is; what gets through, a share, as it is.
      const store = t.keepVolumeNode(storageTexture3D(U.volume, ivec3(int(ix), int(iy), i), vec4(min(L.mul(gain), AIR_STORE_MOST), Tr.x.add(Tr.y).add(Tr.z).div(3))));
      store.toWriteOnly();
      store.toStack();
    });
  })().compute(U.haze.x * U.haze.y, [64]);

  // ---------------------------------------------------------------- the readers
  const camR = (): Any => bottom.add(max(heightKm, 0.001));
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
    hazeAt(ndc: Any, distanceM: Any): Any {
      const w = sqrt(clamp(distanceM.div(HAZE_REACH_M), 0, 1));
      // Over the volume standing now, kept with the others (a volume made again reaches this node too, `swapVolumes`).
      const h = t.keepVolumeNode(texture3D(t.volumeNow, vec3(ndc.x.mul(0.5).add(0.5), ndc.y.mul(0.5).add(0.5), w))).level(0);
      return vec4(h.rgb.div(storeK), h.a);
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
  return { transmittance: tMat, multiScatter: msMat, skyView: svMat, hazeLight, hazeSum, nodes, reads };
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
