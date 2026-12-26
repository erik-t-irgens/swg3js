// The heat haze on the card: hot air drawn into a half-size picture (`src/core/fx/heat.ts` says what is hot and draws it), and
// the frame bent by that picture. Three graphs: the air over lava, a plume of it (behind an engine, before a flame thrower), and
// the bend.
//
// **Where the bend stands in the chain** is after the haze, the clouds and the smoothing over frames, and before the lens. What
// is seen through hot air is seen through all the air behind it, so it is bent hazed, with the glows, the glass and the clouds
// laid over it, and no far ridge takes the sky's haze by moving a pixel. And a picture gathered over frames would average a
// shimmer into a smear and drag it behind whatever moves: bent after, no frame but its own ever sees it.
//
// **What is nearer than the heat is neither bent nor borrowed from**: the heat's picture carries how far off the heat is, and a
// pixel is held against it with the nearest of its neighbours, since the smoothed picture's edges lie up to a pixel from this
// frame's own depth.
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { HeatFrame, HeatProduct, LAVA_NOISE, heatTuning } from '../fx/heat.ts';
import { FX_CAMERA, type FxPass, type FxWarmItem } from '../fx/pass.ts';
import type { FxFrameContext } from '../fx/context.ts';
import type { FxProductId, FxSettings } from '../fxRegistry.ts';
import type { PostFX } from '../postfx.ts';
import { HEAT_NOISE_SIZE } from '../../world/heatNoiseData.ts';
import { heatNoiseTexture } from '../../world/heatNoise.ts';
import type { HeatSources } from '../../world/heatSources.ts';
import { chainMaterial, graph, type ChainGraph } from './gpuChain.ts';
import { liveTexture } from './gpuGround.ts';
import { addOne, viewZOf } from './gpuSsao.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const {
  Fn,
  If,
  abs,
  attribute,
  cameraViewMatrix,
  clamp,
  cross,
  dot,
  float,
  floor,
  ivec2,
  length,
  log2,
  max,
  min,
  mix,
  normalize,
  positionGeometry,
  positionView,
  pow,
  renderGroup,
  screenCoordinate,
  select,
  smoothstep,
  texture3D,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} = TSL as Any;

export const HEAT_NUMBERS = {
  /** Metres over which a lava source fades into the surface it meets. */
  lavaSoft: 0.3,
  /**
   * How far behind the heat of a plume what is seen through it must lie to be bent in full: this share of the plume's length, and no less than so
   * many metres. The nozzle a plume leaves, and the deck and the boxes round it, are right behind it: bent as the land is, a ship's own lights came
   * apart into blobs and its edges waved. A whole length: at half of one the boxes under a wide band, a third of its plume behind it, still did.
   */
  plumeClear: 1,
  plumeSoft: 0.4,
  /** Heat fainter than this is none, and the most one pixel is bent by. */
  least: 0.01,
  most: 2,
  /** The client's: the noise's turns a metre over lava, and the share of the picture full heat bends by. */
  lavaNoise: LAVA_NOISE,
  bend: 0.01,
  /** Fainter than this in the picture bends nothing, and no bend is ever farther than this share of it. */
  seen: 0.001,
  reach: 0.05,
  /** How much nearer than the heat a pixel must be to stand in front of it: a share and metres. */
  before: 0.97,
  beforeBy: 0.1,
  /** The noise's mean, which it settles to where a texel of the picture covers more than one or two of its own (the volume has no smaller copies). */
  mean: 0.49,
} as const;
const N = HEAT_NUMBERS;

/** A slot's picture until one is bound, of the kind that will be: a half float that can be filtered, or a distance that cannot. */
function half(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
function distance(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Float32Array(1), 1, 1, THREE.RedFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- the sources

function sourceMaterial(name: string, side: THREE.Side): NodeMaterial {
  const m = new NodeMaterial();
  m.name = name;
  (m as Any).lights = false;
  m.fog = false;
  m.toneMapped = false;
  m.depthTest = false;
  m.depthWrite = false;
  m.side = side;
  addOne(m);
  return m;
}

/** Heat `much` strong at `z` metres, stirred by the noise at `at`: what both sources write. `fine`: the noise's own texels to one of the picture. */
function stirred(much: Any, z: Any, at: Any, fine: Any): Any {
  const noise = texture3D(heatNoiseTexture());
  const still = smoothstep(0.5, 2.5, log2(max(fine, 1))).toVar();
  const read = (p: Any): Any => mix(noise.sample(p).level(0).x, N.mean, still);
  const p = vec3(at).toVar();
  const g = read(p).toVar();
  const b = read(p.yxz).toVar();
  const r = much.mul(read(p.zyx).add(0.5)).toVar();
  return vec4(r, g.mul(r), b.mul(r), r.mul(z));
}

/** How far off the scene is at this texel of the half-size picture. */
const sceneAt = (depth: Any): Any => depth.load(ivec2(screenCoordinate.xy)).x;

/** The air over a lava table: the table's own polygon floated over the flow, whole to where the client begins its fade. */
export function lavaHeatMaterial(f: HeatFrame): NodeMaterial {
  const m = sourceMaterial('fx.gpu.heat.lava', THREE.FrontSide);
  const depth = liveTexture(f.depth, distance());
  const turns = uniform(f.turns).setGroup(renderGroup);
  const fade = uniform(f.fade).setGroup(renderGroup);
  const eye = uniform(f.eye).setGroup(renderGroup);
  m.fragmentNode = Fn(() => {
    const z = positionView.z.negate().toVar();
    // Worked out here and not at the corners: a triangle kilometres wide cannot carry it between them.
    const much = float(1).sub(clamp(dot(positionView, positionView).sub(fade.x).div(fade.y), 0, 1)).toVar();
    much.mulAssign(clamp(sceneAt(depth).sub(z).div(N.lavaSoft), 0, 1));
    const out = vec4(0).toVar();
    If(much.greaterThanEqual(N.least), () => {
      // The noise lies still on the world: how far from the eye this is, in the world's own ways, and the eye's own place in the noise.
      const off = vec4(positionView, 0).mul(cameraViewMatrix).xyz;
      const at = vec3(off.x.mul(N.lavaNoise).add(eye.x), off.z.mul(N.lavaNoise).add(eye.y), turns.y);
      out.assign(stirred(much, z, at, z.mul(turns.x).mul(N.lavaNoise * HEAT_NOISE_SIZE)));
    });
    return out;
  })();
  return m;
}

/**
 * A plume of hot air, from a row of `PlumeBuffer`: a box round it, and in it the heat each pixel's own line meets, so one seen
 * straight down its length (from behind a ship) is strongest in its middle. A flat one, behind a long band of nozzles, is as wide
 * as the band: the line's nearest place to it is found with its width drawn in to its thickness, and how far off that place lies
 * is asked of its real shape.
 */
export function plumeHeatMaterial(f: HeatFrame): NodeMaterial {
  const m = sourceMaterial('fx.gpu.heat.plume', THREE.BackSide);
  const depth = liveTexture(f.depth, distance());
  const turns = uniform(f.turns).setGroup(renderGroup);
  const at = attribute('hAt', 'vec4');
  const way = attribute('hWay', 'vec4');
  const shape = attribute('hShape', 'vec4');
  const side = attribute('hSide', 'vec4');
  const up = cross(way.xyz, side.xyz);
  // The box, a little past where the heat ends, in the plume's own three ways, and from the eye (where the mesh stands).
  const wide = max(shape.x, shape.y).mul(1.05);
  const here = vec3(positionGeometry.x.mul(side.w.add(wide)), positionGeometry.y.mul(wide), positionGeometry.z.mul(at.w));
  const away = at.xyz.add(side.xyz.mul(here.x)).add(up.mul(here.y)).add(way.xyz.mul(here.z));
  m.positionNode = away;
  const to = varying(here, 'vHeatTo');
  const from = varying(vec3(dot(at.xyz, side.xyz), dot(at.xyz, up), dot(at.xyz, way.xyz)).negate(), 'vHeatFrom');
  const long = varying(vec2(at.w, way.w), 'vHeatLong');
  const form = varying(vec4(shape), 'vHeatForm');
  const reach = varying(side.w, 'vHeatWide');
  m.fragmentNode = Fn(() => {
    const line = to.sub(from).toVar();
    const straight = max(length(line), 1e-4).toVar();
    const ray = line.div(straight).toVar();
    const middle = form.x.add(form.y).mul(0.5);
    const drawnIn = vec3(middle.div(middle.add(reach)), 1, 1).toVar();
    // In that narrowed space the plume is round: the place on its axis the line passes nearest to.
    const w = from.mul(drawnIn).toVar();
    const narrow = ray.mul(drawnIn).toVar();
    const slower = max(length(narrow), 1e-4).toVar();
    const r = narrow.div(slower).toVar();
    const den = float(1).sub(r.z.mul(r.z)).toVar();
    const passes = w.z.sub(r.z.mul(dot(r, w))).div(max(den, 1e-4));
    // Looked straight along, that place is anywhere: the hottest the line goes through is taken, between the eye's own and the far side's.
    const a = clamp(w.z, 0, long.x);
    const b = clamp(to.z, 0, long.x);
    const hottest = clamp(long.x.mul(0.06), min(a, b), max(a, b));
    const t = clamp(mix(hottest, passes, smoothstep(0.005, 0.02, den)), 0, long.x).toVar();
    // How far along the line it is, in metres, and where.
    const s = max(vec3(0, 0, t).sub(w).dot(r), 0).div(slower).toVar();
    const q = from.add(ray.mul(s)).toVar();
    const u = t.div(max(long.x, 1e-3)).toVar();
    const off = vec3(max(abs(q.x).sub(reach), 0), q.y, q.z.sub(t));
    const core = float(1).sub(smoothstep(0, max(mix(form.x, form.y, u), 1e-3), length(off))).toVar();
    const much = long.y.mul(core).mul(core).mul(pow(max(float(1).sub(u), 0), 1.3)).mul(smoothstep(0, 0.06, u)).toVar();
    const z = s.mul(positionView.z.negate()).div(straight).toVar();
    // What stands behind the heat, which is what the scene's distances say but for the nozzle the plume leaves: an engine's fire is a light and has no distance
    // there, so through one the land far behind would be read. The box begins at the plume's own mouth, and a line that leaves the box by that ends on the nozzle.
    const scene = sceneAt(depth).toVar();
    const mouth = to.z.lessThan(long.x.mul(0.5)).and(length(vec2(max(abs(to.x).sub(reach), 0), to.y)).lessThan(form.x));
    const behind = select(mouth, min(scene, positionView.z.negate()), scene);
    // Held to the most a pixel is bent by before it fades: a plume is up to four times as hot as that, and faded from there it would still bend in full close behind.
    much.assign(min(much, N.most).mul(smoothstep(0, max(long.x.mul(N.plumeClear), N.plumeSoft), behind.sub(z))));
    const out = vec4(0).toVar();
    If(much.greaterThanEqual(N.least), () => {
      // Across the plume in its own two ways, along it against the stream, and time in the third.
      const p = vec3(q.x.mul(form.z).mul(1.4), t.mul(form.z).sub(form.w), q.y.mul(form.z).mul(1.4).add(turns.z));
      out.assign(stirred(much, z, p, form.z.mul(HEAT_NOISE_SIZE).mul(z).mul(turns.x)));
    });
    return out;
  })();
  return m;
}

// ---------------------------------------------------------------- the bend

/** What the bend reads, kept by the pass and written in place. */
export interface BendInputs {
  input: { value: THREE.Texture | null };
  heat: { value: THREE.Texture | null };
  /** The scene's depth, one picture for a chain's life, and whether it is reversed. */
  depth: THREE.Texture;
  reversed: boolean;
  /** (near, far, the scene's width, its height). */
  scene: THREE.Vector4;
  /** (how far full heat bends, 1 while what is nearer is left alone, 1 for the client's own offset, 1 while hot air is tinted). */
  how: THREE.Vector4;
}

/** The picture bent by the heat: a pixel in hot air takes its colour from beside it, where it is as hot and not nearer than the heat. */
export function heatBendGraph(u: BendInputs): ChainGraph {
  const m = chainMaterial('fx.gpu.heatHaze');
  const input = liveTexture(u.input, half());
  const heat = liveTexture(u.heat, half());
  const depth = liveTexture({ value: u.depth }, u.depth);
  const scene = uniform(u.scene).setGroup(renderGroup);
  const how = uniform(u.how).setGroup(renderGroup);
  /** Whether what is drawn at `at`, or a pixel beside it, stands in front of the heat `h` there. */
  const inFront = (at: Any, h: Any): Any => {
    const size = scene.zw;
    const px = ivec2(floor(at.mul(size)));
    const read = (x: number, y: number): Any => depth.load(clamp(px.add(ivec2(x, y)), ivec2(0), ivec2(size).sub(1))).x;
    const nearer = u.reversed ? max : min;
    const d = nearer(nearer(nearer(read(0, 0), read(1, 0)), nearer(read(-1, 0), read(0, 1))), read(0, -1));
    return how.y.greaterThan(0.5).and(viewZOf(d, scene.x, scene.y, u.reversed).lessThan(h.w.div(h.x).mul(N.before).sub(N.beforeBy)));
  };
  m.fragmentNode = Fn(() => {
    const st = uv();
    const out = vec4(input.sample(st).level(0)).toVar();
    const h = vec4(heat.sample(st).level(0)).toVar();
    If(h.x.greaterThanEqual(N.seen), () => {
      If(inFront(st, h).not(), () => {
        const k = min(h.x, N.most).toVar();
        // The noise itself, 0 to 1, its mean 0.49: centred, so faint heat bends a little and not a fixed amount.
        const n = h.yz.div(h.x).toVar();
        const off = select(how.z.greaterThan(0.5), n.mul(min(k, 1)).sub(0.5).mul(N.bend), n.sub(0.5).mul(k).mul(how.x)).toVar();
        const at = st.add(off).toVar();
        const there = vec4(heat.sample(at).level(0)).toVar();
        // The client's rule: colour only from somewhere hot, to its own heat's scale, so a soft edge is not cut.
        const taken = abs(off.x).add(abs(off.y)).lessThan(N.reach).and(there.x.greaterThanEqual(min(k, 1).mul(0.5))).and(there.x.greaterThanEqual(N.seen));
        If(taken, () => {
          If(inFront(at, there).not(), () => {
            out.assign(input.sample(at).level(0));
          });
        });
        out.assign(vec4(out.x, out.y.add(how.w.mul(k).mul(0.25)), out.z.add(how.w.mul(k).mul(0.25)), out.w));
      });
    });
    return out;
  })();
  return graph(m, 3, { uniforms: { scene, how }, textures: { input, heat, depth } });
}

const BEND_NEEDS: readonly FxProductId[] = ['heat'];

/** The bend, drawn on the frames something hot is in sight and on no other. */
export class GpuHeatHazePass implements FxPass {
  readonly id = 'heatHaze' as const;
  readonly timerLabel = 'pass:heatHaze';
  private readonly product: HeatProduct;
  private readonly u: BendInputs;
  private readonly g: ChainGraph;
  /** The last frame the chain asked this pass (it asks only with the setting on and no console override off). */
  private askedFrame = -1;

  constructor(product: HeatProduct, depth: THREE.Texture, reversed: boolean) {
    this.product = product;
    this.u = { input: { value: null }, heat: { value: null }, depth, reversed, scene: new THREE.Vector4(0.05, 9000.5, 0.5, 0.5), how: new THREE.Vector4(0.005, 0.5, 0.5, 0.5) };
    this.g = heatBendGraph(this.u);
  }

  /** Strength above nought, and something hot in view this frame. */
  enabled(ctx: FxFrameContext): boolean {
    this.askedFrame = ctx.frame;
    return ctx.settings.heatHazeStrength > 0 && this.product.gather(ctx);
  }

  needs(_ctx: FxFrameContext): readonly FxProductId[] {
    return BEND_NEEDS;
  }

  prepare(ctx: FxFrameContext): void {
    const u = this.u;
    u.heat.value = ctx.products.heat;
    u.scene.x = ctx.near;
    u.scene.y = ctx.far;
    u.scene.z = ctx.width;
    u.scene.w = ctx.height;
    u.how.x = N.bend * ctx.settings.heatHazeStrength;
    u.how.y = heatTuning.gate ? 1 : 0;
    u.how.z = heatTuning.clientOffset ? 1 : 0;
    u.how.w = heatTuning.show ? 1 : 0;
  }

  render(ctx: FxFrameContext, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget | null): boolean {
    this.u.input.value = input.texture;
    ctx.renderer.setRenderTarget(output);
    ctx.renderer.render(this.g.mesh, FX_CAMERA);
    return true;
  }

  setSize(_width: number, _height: number, _settings: FxSettings): void {}

  materials(): FxWarmItem[] {
    return [{ material: this.g.material, object: this.g.mesh, where: 'target' }];
  }

  /** From stored values only, never `gather`: why the pass did not draw last frame. */
  reason(ctx: FxFrameContext): string | null {
    // Not asked last frame at all: the setting or a console override kept it off, which the listing says
    // itself. Asked of the pass, not the product, since fxView('heat') gathers with the pass off.
    if (this.askedFrame !== ctx.frame - 1) return null;
    if (!(ctx.settings.heatHazeStrength > 0)) return 'strength 0';
    if (this.product.gatheredFrame !== ctx.frame - 1) return null;
    return this.product.stats.drewLastFrame ? null : 'no heat source in view';
  }

  dispose(): void {
    this.g.material.dispose();
  }
}

/** The heat's picture and the bend put on a chain. */
export function installHeatHaze(postfx: PostFX, sources: HeatSources, renderer: Any): void {
  const reversed = renderer.reversedDepthBuffer === true;
  const frame = new HeatFrame();
  const product = new HeatProduct(sources, frame, lavaHeatMaterial(frame), plumeHeatMaterial(frame), reversed);
  postfx.registerProduct(product);
  postfx.registerPass(new GpuHeatHazePass(product, postfx.sceneTarget.depthTexture as THREE.Texture, reversed));
}
