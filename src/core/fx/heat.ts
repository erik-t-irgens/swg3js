// Heat haze: the client's 2d_heat_composite, over lava, behind running engines and in front of a held
// flame thrower. Two steps: every source drawn into a half-resolution RGBA16F picture of its own (this
// file), and the frame bent by it (`src/core/gpu/gpuHeat.ts`, which holds the graphs of both).
//
// The heat's red is how strong it is, green and blue the noise weighted by it, alpha how far off it is,
// weighted likewise; blended One, One, so overlapping sources average (the bend reads each back as
// itself over red). Each source tests itself against the scene's depth texel for texel through
// `linearDepthHalf`, so heat behind a wall is not drawn and heat meeting a surface fades into it.
// Nothing here writes depth or touches the scene target, and no light is in it.
//
// Sources: the lava tables World hands to `HeatSources` (the table polygon floated two metres over
// the flow, faded from 71 to 84 m as the client did, drawn only within 84 m of the table's actual
// outline), and plumes put by providers once a frame from inside PostFX.end (one instanced draw).
// `gather` culls them and runs the providers; it is called only from inside the frame (the pass's
// `enabled`, the product's `render`), never from the console.
import * as THREE from 'three';
import { FX_LAYERS, type FxProductId, type FxSettings } from '../fxRegistry.ts';
import type { FxFrameContext } from './context';
import type { FxProduct, FxWarmItem } from './pass';
import { HEAT_NOISE_SIZE } from '../../world/heatNoiseData.ts';
import { PLUME_FLOATS, PlumeBuffer, polygonDistance2, type HeatSources, type LavaHeatTable, type PlumeBall } from '../../world/heatSources.ts';

/** The most plumes drawn in a frame: every engine of a dozen ships, and a flame. */
export const HEAT_PLUME_MAX = 48;

/** Console tuning (`__debug.heat`), kept across effect rebuilds. Defaults are the client's where it had one. */
export const heatTuning = {
  /** Tint hot pixels cyan (the client's showRectColorFactor). */
  show: false,
  /** The client's (n x r - 0.5) offset instead of the centred one. */
  clientOffset: false,
  /** Nothing nearer than the heat is bent, or taken from. */
  gate: true,
  /** Metres: lava heat full to here (the square root of the client's 5000). */
  fadeStart: 70.7,
  /** And none past here (the square root of 7000). */
  fadeEnd: 83.7,
  /** Metres the lava heat floats over the lava. */
  lift: 2,
  /** Metres: plumes fade out from 0.6 of this, and are not drawn past it. */
  plumeRange: 200,
  /** Heat texels of radius below which a plume is skipped. */
  minPlumePixels: 2,
  /** The client's frac(time x 0.5). */
  lavaNoiseRate: 0.5,
  plumeNoiseRate: 1.5,
};

/** What the sources' graphs read, written in place once a frame. */
export class HeatFrame {
  /** The half-resolution picture of distances the sources are tested against. */
  readonly depth: { value: THREE.Texture | null } = { value: null };
  /** (the angle one heat texel covers, the lava noise's turn, the plumes' noise's turn, 0), each turn 0 to 1. */
  readonly turns = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** (the square of where the lava's heat begins to fade, and of where it ends less that). */
  readonly fade = new THREE.Vector2(0.5, 0.5);
  /** Where the eye is in the lava's noise along the world's x and z, in turns of it, the whole ones left out: no place far from the world's middle is handed to the card. */
  readonly eye = new THREE.Vector2(0.5, 0.5);
}

/** The client's: the noise's turns a metre over lava. */
export const LAVA_NOISE = 0.25;

const BLACK = new THREE.Color(0, 0, 0);
const halfOf = (v: number) => Math.max(1, Math.ceil(v / 2));
const savedColor = new THREE.Color();
const HEAT_PRODUCT_NEEDS: readonly FxProductId[] = ['linearDepthHalf'];
/** The camera must be this far over a table's lava for its heat to be drawn (the surface stays under the eye). */
const LAVA_EYE_CLEARANCE = 0.25;

/** What `gather` found and the product drew, for `__debug.heat`. */
export interface HeatStats {
  lavaNear: number;
  lavaDrawn: number;
  plumesPushed: number;
  plumesDrawn: number;
  plumesTooSmall: number;
  drewLastFrame: boolean;
}

/**
 * The heat in the air, at half resolution. A depth product: its own target, reading `linearDepthHalf`,
 * drawing its own meshes through a camera of its own.
 */
export class HeatProduct implements FxProduct {
  readonly id = 'heat' as const;
  readonly kind = 'depth' as const;
  readonly timerLabel = 'product:heat';
  readonly stats: HeatStats = { lavaNear: 0, lavaDrawn: 0, plumesPushed: 0, plumesDrawn: 0, plumesTooSmall: 0, drewLastFrame: false };
  /** The frame `gather` last ran for (-1 before the first), so the pass and the console can tell a stale answer. */
  gatheredFrame = -1;
  private gatheredAny = false;
  private readonly sources: HeatSources;
  private readonly frame: HeatFrame;
  private readonly lavaMaterial: THREE.Material;
  private readonly plumeMaterial: THREE.Material;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly group = new THREE.Group();
  /** The game camera's projection and place, copied each frame it draws: the same kind of camera the warm-up compiles through, seeing the heat's layer alone. */
  private readonly camera = new THREE.PerspectiveCamera();
  /** One mesh per lava table, parallel to `lavaTables`, over positions of its own: whatever else a table's geometry carries, one program draws them all. */
  private readonly lavaMeshes: THREE.Mesh[] = [];
  private lavaTables: readonly LavaHeatTable[] = [];
  private builtVersion = -1;
  /** Drawn by no frame: what the two programs are compiled with. */
  private readonly warm: readonly [THREE.Mesh, THREE.Mesh];
  private readonly plumeGeometry = new THREE.InstancedBufferGeometry();
  private readonly plumes: THREE.Mesh;
  private readonly buffer = new PlumeBuffer(HEAT_PLUME_MAX);
  private readonly rows = new THREE.InstancedInterleavedBuffer(this.buffer.data, PLUME_FLOATS);
  private readonly range = { start: 0, count: 0 };
  /** The view's four sides, four numbers each. */
  private readonly sides = new Float64Array(16);
  private providerFailed = false;

  /** `lava` and `plume` are the two sources' materials, reading `frame`; `reversed`, whether the renderer's depth is. */
  constructor(sources: HeatSources, frame: HeatFrame, lava: THREE.Material, plume: THREE.Material, reversed: boolean) {
    this.sources = sources;
    this.frame = frame;
    this.lavaMaterial = lava;
    this.plumeMaterial = plume;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
      samples: 0,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
    this.target.texture.name = 'fx.heat';
    this.group.name = 'fx.heat';
    this.group.matrixWorldAutoUpdate = false;
    const cam = this.camera as THREE.PerspectiveCamera & { _reversedDepth?: boolean };
    cam.matrixWorldAutoUpdate = false;
    cam.layers.set(FX_LAYERS.heat);
    // Turned as three would turn it at its first draw, so three never works its projection out again over the copy.
    cam.coordinateSystem = THREE.WebGPUCoordinateSystem;
    if (reversed) cam._reversedDepth = true;

    // The box a plume is looked for in, from where it leaves (z 0) to its end (z 1): closed and convex, so each pixel it
    // covers has one back face, whether the camera is outside it or in it.
    const box = new THREE.BoxGeometry(2, 2, 1).translate(0, 0, 0.5);
    const g = this.plumeGeometry;
    g.setIndex(box.getIndex());
    g.setAttribute('position', box.getAttribute('position'));
    ['hAt', 'hWay', 'hShape', 'hSide'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.rows, 4, i * 4)));
    g.instanceCount = 0;
    this.plumes = this.mesh('fx.heat.plumes', g, plume);
    this.group.add(this.plumes);
    this.warm = [this.mesh('fx.heat.lava', bare(new THREE.PlaneGeometry(1, 1)), lava), this.mesh('fx.heat.plume', g, plume)];
    for (const m of this.warm) m.visible = true;

    this.buffer.cull = (ball) => this.seen(ball);
  }

  private mesh(name: string, geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(geometry, material);
    m.name = name;
    m.layers.set(FX_LAYERS.heat);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    m.visible = false;
    return m;
  }

  /**
   * The four sides of this frame's view, read out of its matrix (three's own way of it makes numbers). What stands behind the eye is
   * outside one of them, and what is too far the ranges leave out.
   */
  private look(viewProj: THREE.Matrix4): void {
    const m = viewProj.elements;
    const p = this.sides;
    for (let i = 0; i < 4; i++) {
      const row = i >> 1;
      const sign = i & 1 ? -1 : 1;
      const x = m[3] + sign * m[row];
      const y = m[7] + sign * m[4 + row];
      const z = m[11] + sign * m[8 + row];
      const l = Math.sqrt(x * x + y * y + z * z);
      p[i * 4] = x / l;
      p[i * 4 + 1] = y / l;
      p[i * 4 + 2] = z / l;
      p[i * 4 + 3] = (m[15] + sign * m[12 + row]) / l;
    }
  }

  /** Whether any of a ball stands in this frame's view. */
  private seen(ball: PlumeBall): boolean {
    const p = this.sides;
    for (let i = 0; i < 16; i += 4) if (p[i] * ball.x + p[i + 1] * ball.y + p[i + 2] * ball.z + p[i + 3] < -ball.r) return false;
    return true;
  }

  /** And whether any of the air over a table does: its box's corner that lies farthest into each side. */
  private tableSeen(t: LavaHeatTable, lift: number): boolean {
    const p = this.sides;
    for (let i = 0; i < 16; i += 4) if (p[i] * (p[i] > 0 ? t.maxX : t.minX) + p[i + 1] * (p[i + 1] > 0 ? t.height + lift : t.height) + p[i + 2] * (p[i + 2] > 0 ? t.maxZ : t.minZ) + p[i + 3] < 0) return false;
    return true;
  }

  get texture(): THREE.Texture {
    return this.target.texture;
  }

  needs(_ctx: FxFrameContext): readonly FxProductId[] {
    return HEAT_PRODUCT_NEEDS;
  }

  /**
   * Cull the sources for this frame and run the plume providers; true when anything will draw. Cached
   * per ctx.frame. Called only from inside PostFX.end (the pass's `enabled`, this render); nothing on
   * the console path calls it, so a call between frames cannot fill the cache with the next frame's
   * number and last frame's matrices.
   */
  gather(ctx: FxFrameContext): boolean {
    if (this.gatheredFrame === ctx.frame) return this.gatheredAny;
    this.gatheredFrame = ctx.frame;
    const src = this.sources;
    // The one allocation on this path, and on purpose: a mesh per lava table, once per planet loaded.
    if (src.lavaVersion !== this.builtVersion) this.rebuildLava();
    this.look(ctx.viewProj);
    const c = ctx.cameraPos;
    const T = heatTuning;
    const lift = Math.max(0, T.lift);
    const R2 = T.fadeEnd * T.fadeEnd;
    let near = 0;
    let drawn = 0;
    const tables = this.lavaTables;
    for (let i = 0; i < tables.length; i++) {
      const t = tables[i];
      const mesh = this.lavaMeshes[i];
      mesh.visible = false;
      // Over the lava by more than the clearance, so the heat surface stays under the eye.
      const above = c.y - t.height;
      if (!(above > LAVA_EYE_CLEARANCE)) continue;
      const dy = Math.max(0, above - lift);
      const dy2 = dy * dy;
      const bx = Math.max(t.minX - c.x, 0, c.x - t.maxX);
      const bz = Math.max(t.minZ - c.z, 0, c.z - t.maxZ);
      if (bx * bx + bz * bz + dy2 >= R2) continue;
      if (polygonDistance2(c.x, c.z, t.points) + dy2 >= R2) continue;
      near++;
      if (!this.tableSeen(t, lift)) continue;
      mesh.visible = true;
      mesh.matrixWorld.elements[13] = Math.min(lift, above - LAVA_EYE_CLEARANCE);
      drawn++;
    }

    const buf = this.buffer;
    buf.reset(c);
    buf.range = Math.max(1, T.plumeRange);
    buf.focalPixels = halfOf(ctx.height) / 2 / Math.max(ctx.tanHalfFov.y, 1e-6);
    buf.minPixels = T.minPlumePixels;
    try {
      src.runProviders(buf);
    } catch (err) {
      // A provider that throws must not take the frame with it: its plumes this frame are lost.
      if (!this.providerFailed) console.warn('heat haze: a plume provider failed', err);
      this.providerFailed = true;
    }
    const n = buf.count;
    this.plumeGeometry.instanceCount = n;
    this.plumes.visible = n > 0;
    if (n > 0) {
      // Told from the eye, so the mesh stands at it.
      this.plumes.matrixWorld.makeTranslation(c);
      this.range.count = n * PLUME_FLOATS;
      if (this.rows.updateRanges.length === 0) this.rows.updateRanges.push(this.range);
      this.rows.needsUpdate = true;
    }

    const st = this.stats;
    st.lavaNear = near;
    st.lavaDrawn = drawn;
    st.plumesPushed = buf.pushed;
    st.plumesDrawn = n;
    st.plumesTooSmall = buf.tooSmall;
    this.gatheredAny = drawn > 0 || n > 0;
    // What the product will draw this frame; `render` confirms it on the frames it runs.
    st.drewLastFrame = this.gatheredAny;
    return this.gatheredAny;
  }

  render(ctx: FxFrameContext): void {
    // Cached: the pass's `enabled` already gathered this frame; this also serves fxView('heat') with the pass off.
    const any = this.gather(ctx);
    const r = ctx.renderer;
    r.setRenderTarget(this.target);
    r.getClearColor(savedColor);
    const savedAlpha = r.getClearAlpha();
    r.setClearColor(BLACK, 0);
    r.clear(true, false, false);
    r.setClearColor(savedColor, savedAlpha);
    this.stats.drewLastFrame = any;
    if (!any) return;
    const T = heatTuning;
    const f = this.frame;
    f.depth.value = ctx.products.linearDepthHalf;
    f.turns.x = (2 * ctx.tanHalfFov.y) / halfOf(ctx.height);
    // The turns wrapped here, in double precision, so no shader ever carries a large, growing time.
    f.turns.y = (ctx.time * T.lavaNoiseRate) % 1;
    f.turns.z = (ctx.time * T.plumeNoiseRate) % 1;
    f.eye.x = (ctx.cameraPos.x * LAVA_NOISE) % 1;
    f.eye.y = (ctx.cameraPos.z * LAVA_NOISE) % 1;
    const f0 = Math.max(0, T.fadeStart);
    const f1 = Math.max(f0 + 0.01, T.fadeEnd);
    f.fade.x = f0 * f0;
    f.fade.y = f1 * f1 - f0 * f0;
    const to = this.camera;
    const from = ctx.camera;
    to.projectionMatrix.copy(from.projectionMatrix);
    to.projectionMatrixInverse.copy(from.projectionMatrixInverse);
    to.matrixWorld.copy(from.matrixWorld);
    to.matrixWorldInverse.copy(from.matrixWorldInverse);
    to.near = from.near;
    to.far = from.far;
    r.render(this.group, to);
  }

  setSize(width: number, height: number, _settings: FxSettings): void {
    // The same texels as linearDepthHalf, which the sources fetch texel for texel.
    this.target.setSize(halfOf(width), halfOf(height));
  }

  /** Each program against the very target it draws into, through the camera it is drawn with. */
  materials(): FxWarmItem[] {
    return this.warm.map((object) => ({ material: object.material as THREE.Material, object, where: 'target', into: this.target, camera: this.camera }));
  }

  /** For `__debug.heat`: what drew last frame, the target's size and the noise. Reads stored values only. */
  describe(): object {
    return {
      ...this.stats,
      lavaTables: this.lavaTables.length,
      target: [this.target.width, this.target.height],
      noise: `runtime ${HEAT_NOISE_SIZE}^3`,
    };
  }

  dispose(): void {
    this.dropLava();
    this.group.remove(this.plumes);
    this.target.dispose();
    this.lavaMaterial.dispose();
    this.plumeMaterial.dispose();
    this.plumeGeometry.dispose();
    this.warm[0].geometry.dispose();
    // The noise volume is shared by every heat source and the lava, and is never disposed.
  }

  private dropLava(): void {
    for (const m of this.lavaMeshes) {
      this.group.remove(m);
      m.geometry.dispose();
    }
    this.lavaMeshes.length = 0;
    this.lavaTables = [];
  }

  /** New lava tables: one mesh each over a copy of the table's own corners; the old ones let go, their tables' geometries (World's) untouched. */
  private rebuildLava(): void {
    this.dropLava();
    const tables = this.sources.lava;
    for (const t of tables) {
      const mesh = this.mesh(`fx.heat.lava:${t.name}`, bare(t.geometry), this.lavaMaterial);
      this.group.add(mesh);
      this.lavaMeshes.push(mesh);
    }
    this.lavaTables = tables;
    this.builtVersion = this.sources.lavaVersion;
  }
}

/** A geometry's corners and nothing else, its own to let go. */
function bare(from: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', (from.getAttribute('position') as THREE.BufferAttribute).clone());
  const index = from.getIndex();
  if (index) g.setIndex(index.clone());
  return g;
}
