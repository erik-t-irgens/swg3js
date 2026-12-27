// The thin rays laid on the picture (a trial, `thinRays.ts`): each pixel asks the fan (`thinFan.ts`) at its own way round the sun, its own way
// off it and its own distance, and takes the difference between what the sun's maps say its air sends and what the haze's near cells put
// there. It draws after the haze and the clouds, whose light the difference belongs to, and before the edge smoothing; where a cloud stands
// before the pixel's own thing the difference is parted at the cloud, as the haze is. One full-screen draw,
// and none at all on a frame the fan was not worked for: with the thin rays off, at night, in a room's dark or in space. The long rays of the
// hills (`longFan.ts`) are laid on in the same draw, by themselves or with these.
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import type { FxFrameContext } from '../../core/fx/context.ts';
import { FX_CAMERA, type FxPass, type FxWarmItem } from '../../core/fx/pass.ts';
import type { FxPassId, FxProductId } from '../../core/fxRegistry.ts';
import { CHAIN_NUMBERS, chainMaterial, graph, storedOf, type ChainGraph } from '../../core/gpu/gpuChain.ts';
import { liveTexture } from '../../core/gpu/gpuGround.ts';
import { AIR } from './airApi.ts';
import { seeTextureOf } from './airSee.ts';
import { foldedCubic } from './hazeRead.ts';
import { CLOUD_DRAW } from '../clouds/cloudTune.ts';
import { cloudsBefore } from '../clouds/cloudMarch.ts';
import { FAN, FAN_WIDE, RAYS_ASKED, raysAsked } from './thinRays.ts';
import type { ThinFan } from './thinFan.ts';
import { LONG, LONG_WIDE } from './longRays.ts';
import { longPlaceOf, type LongFan } from './longFan.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, abs, asin, atan, clamp, float, floatBitsToUint, floor, ivec2, length, log, max, min, mix, normalize, renderGroup, select, sqrt, texture, texture3D, uint, uniform, uv, vec2, vec3, vec4 } = TSL as Any;

/** The fan of the tables standing now, or none: SWG's sky, or before the air is made. */
const fanNow = (): ThinFan | null => ((AIR.tables as Any)?.fan as ThinFan | undefined) ?? null;
const longNow = (): LongFan | null => ((AIR.tables as Any)?.long as LongFan | undefined) ?? null;

interface ThinInputs {
  input: { value: THREE.Texture | null };
  depth: THREE.Texture;
  see: THREE.Texture;
  reversed: boolean;
  /** (near, far, 1 while the camera is inside a building, 1 on a frame the clouds were drawn). */
  p0: THREE.Vector4;
  /** (tan of half the view across, tan of half the view up, the scene's width, its height). */
  p1: THREE.Vector4;
  /** The camera's turn. */
  turn: THREE.Matrix3;
}

const NOT_A_NUMBER = 0x7f800000;
const bad = (x: Any): Any => floatBitsToUint(x).bitAnd(uint(NOT_A_NUMBER)).equal(uint(NOT_A_NUMBER));

/** A black texel: the picture's slot until the runner binds one. */
function black(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * The fan as a pixel reads it: the light to lay on, in the scene's units, for the unit way `w` in the world as far as `dist` metres. Under nought
 * where the cells put more there than comes. Nothing past the last way or where the answer is no number. `tag` names what a second reading in one
 * program keeps.
 */
export function thinReader(fan: ThinFan): { at: (w: Any, dist: Any, tag?: string) => Any; uniforms: Record<string, Any>; rays: Any } {
  const rays = texture3D(fan.picture);
  const sun = uniform(fan.sun).setGroup(renderGroup);
  const up = uniform(fan.up).setGroup(renderGroup);
  const aside = uniform(fan.aside).setGroup(renderGroup);
  const law = uniform(fan.law).setGroup(renderGroup);
  const store = uniform(fan.store).setGroup(renderGroup);
  const at = (w: Any, dist: Any, tag = ''): Any => {
    // Which line, how far off the sun, how far away.
    const y = w.dot(aside.xyz).toVar(`thinY${tag}`);
    const x = w.dot(up.xyz).toVar(`thinX${tag}`);
    const off = atan(length(vec2(x, y)), w.dot(sun.xyz)).toVar(`thinOff${tag}`);
    const round = atan(y, x).div(2 * Math.PI).toVar(`thinRound${tag}`);
    const deep = clamp(log(max(dist.div(law.w), 1)).div(law.z).mul(FAN.depths - 1), 0, FAN.depths - 1).add(0.5).div(FAN.depths).toVar(`thinDeep${tag}`);
    // Smoothly from way to way, by the haze's own folded weights: straight between them a ray's edge would be a row of small steps.
    const p = sqrt(off.div(FAN_WIDE)).mul(FAN.angles).sub(0.5).toVar(`thinP${tag}`);
    const i = floor(p).toVar(`thinI${tag}`);
    const f = foldedCubic(p.sub(i), { float });
    const one = (k: Any): Any => vec4(rays.sample(vec3(round, i.add(k).add(0.5).div(FAN.angles), deep)).level(0)).rgb;
    const got = mix(one(f.a), one(f.b), f.share).mul(min(dist.div(law.w), 1)).div(store.x).mul(law.y).toVar(`thinGot${tag}`);
    If(off.greaterThan(FAN_WIDE).or(bad(got.x)).or(bad(got.y)).or(bad(got.z)), () => {
      got.assign(vec3(0));
    });
    return got;
  };
  return { at, uniforms: { sun, up, aside, law, store }, rays };
}

/** The long rays' fan (`longFan.ts`) as a pixel reads it, the same way: its line by the compass, its way by its height over the level. */
export function longReader(fan: LongFan): { at: (w: Any, dist: Any, tag?: string) => Any; law: Any; rays: Any } {
  const rays = texture3D(fan.picture);
  const law = uniform(fan.law).setGroup(renderGroup);
  const store = uniform(fan.store).setGroup(renderGroup);
  const at = (w: Any, dist: Any, tag = ''): Any => {
    const over = asin(clamp(w.y, -1, 1)).toVar(`longOver${tag}`);
    const round = atan(w.z, w.x).div(2 * Math.PI).toVar(`longRound${tag}`);
    // Nought at the sun maps' end, and from there between the slices' ends as the haze itself is read.
    const deep = sqrt(clamp(dist.sub(law.x).div(law.y), 0, 1)).mul(LONG.stretches).sub(1).toVar(`longDeep${tag}`);
    const p = longPlaceOf(over).toVar(`longP${tag}`);
    const i = floor(p).toVar(`longI${tag}`);
    const f = foldedCubic(p.sub(i), { float });
    const one = (k: Any): Any => vec4(rays.sample(vec3(round, i.add(k).add(0.5).div(LONG.ways), clamp(deep, 0, LONG.stretches - 1).add(0.5).div(LONG.stretches))).level(0)).rgb;
    const got = mix(one(f.a), one(f.b), f.share).mul(clamp(deep.add(1), 0, 1)).div(store.x).toVar(`longGot${tag}`);
    If(abs(over).greaterThan(LONG_WIDE).or(bad(got.x)).or(bad(got.y)).or(bad(got.z)), () => {
      got.assign(vec3(0));
    });
    return got;
  };
  return { at, law, rays };
}

function thinGraph(u: ThinInputs, fan: ThinFan, long: LongFan): ChainGraph {
  const m = chainMaterial('fx.gpu.thinRays');
  const input = liveTexture(u.input, black());
  const depth = texture(u.depth);
  const see = texture(u.see);
  const p0 = uniform(u.p0).setGroup(renderGroup);
  const p1 = uniform(u.p1).setGroup(renderGroup);
  const turn = uniform(u.turn).setGroup(renderGroup);
  const reader = thinReader(fan);
  const far = longReader(long);
  const clouds = cloudsBefore();
  m.fragmentNode = Fn(() => {
    const st = uv();
    const px = ivec2(st.mul(p1.zw));
    const c = vec4(input.sample(st)).toVar('thinC');
    const s = vec4(see.load(px)).toVar('thinS');
    // Where the layer holds no number it is read as none, as the haze and the clouds read it: the bloom would spread such a pixel into a black box.
    If(bad(s.x).or(bad(s.y)).or(bad(s.z)).or(bad(s.w)), () => {
      s.assign(vec4(0, 0, 0, 1));
    });
    const d = float(depth.load(px).x).toVar('thinD');
    // The pixel's way in the world, and how far off along it the solid stands; the sky has the whole of the way.
    const v = vec3(st.x.mul(2).sub(1).mul(p1.x), float(1).sub(st.y.mul(2)).mul(p1.y), -1).toVar('thinV');
    const z = u.reversed ? p0.x.mul(p0.y).div(p0.x.add(d.mul(p0.y.sub(p0.x)))) : p0.x.mul(p0.y).div(p0.y.sub(d.mul(p0.y.sub(p0.x))));
    const sky = u.reversed ? d.lessThanEqual(0) : d.greaterThanEqual(1);
    const dist = select(sky, float(1e6), z.mul(length(v))).toVar('thinDist');
    const w = normalize(turn.mul(v)).toVar('thinW');
    const got = vec3(0).toVar('thinAll');
    // What both fans hold as far as `to` metres out, put to `sum`.
    const gather = (sum: Any, to: Any, tag = ''): void => {
      If(reader.uniforms.sun.w.greaterThan(0.5), () => {
        sum.addAssign(reader.at(w, to, tag));
      });
      If(far.law.z.greaterThan(0.5), () => {
        sum.addAssign(far.at(w, to, tag));
      });
    };
    gather(got, dist);
    // A cloud before the pixel's own thing hides it and the air past the cloud: as much as it lets through keeps the whole of the way, the rest is
    // the air as far as the cloud alone, which is how the clouds were laid on the haze this is the difference from. Nothing is looked up where
    // there is nothing to lay.
    If(p0.w.greaterThan(0.5).and(got.x.notEqual(0).or(got.y.notEqual(0)).or(got.z.notEqual(0))), () => {
      const cloud = clouds.at(st, dist);
      If(cloud.through.lessThan(0.999), () => {
        const before = vec3(0).toVar('thinBefore');
        gather(before, min(cloud.mean, dist), 'Before');
        got.assign(got.mul(cloud.through).add(before.mul(float(1).sub(cloud.through)).mul(cloud.air)));
      });
    });
    // In front of it stands what the see-through layer holds; and a room takes no haze, so no rays either.
    const room = s.a.lessThan(0).and(p0.z.greaterThan(0.5));
    const lay = select(room, vec3(0), got.mul(storedOf()).mul(abs(s.a)));
    return vec4(clamp(c.rgb.add(lay), vec3(0), vec3(CHAIN_NUMBERS.sanitize.stored)), 1);
  })();
  return graph(m, 7, { uniforms: { p0, p1, turn, ...reader.uniforms, long: far.law, ...clouds.uniforms }, textures: { input, depth, see, rays: reader.rays, long: far.rays, ...clouds.textures } });
}

/** The pass. Registered by the WebGPU chain's spine under our sky alone; warmed with the others whether the thin rays are on or not. */
export class ThinRaysPass implements FxPass {
  readonly id: FxPassId = 'godRays';
  readonly timerLabel = 'pass:godRays';
  private readonly inputs: ThinInputs | null;
  private g: ChainGraph | null = null;

  constructor(renderer: Any, sceneTarget: THREE.RenderTarget) {
    const see = seeTextureOf(sceneTarget.texture);
    this.inputs = see
      ? {
          input: { value: null },
          depth: sceneTarget.depthTexture as THREE.Texture,
          see,
          reversed: renderer.reversedDepthBuffer === true,
          p0: new THREE.Vector4(0.05, 9000.5, 0.5, 0.5),
          p1: new THREE.Vector4(0.5, 0.5, 1.5, 1.5),
          turn: new THREE.Matrix3().set(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5),
        }
      : null;
  }

  private made(): ChainGraph | null {
    const fan = fanNow();
    const long = longNow();
    if (this.g === null && this.inputs !== null && fan !== null && long !== null) this.g = thinGraph(this.inputs, fan, long);
    return this.g;
  }

  enabled(ctx: FxFrameContext): boolean {
    // Asked at all, the settings want this pass: the fans are worked for it (`raysAsked`).
    RAYS_ASKED.since = 0;
    return this.stands(ctx);
  }

  /** Whether there is anything to lay on this frame. */
  private stands(ctx: FxFrameContext): boolean {
    const fan = fanNow();
    const long = longNow();
    return this.g !== null && fan !== null && long !== null && (fan.sun.w > 0.5 || long.law.z > 0.5) && AIR.frame.on && AIR.tables !== null && AIR.tables.ready && !ctx.space;
  }

  needs(_ctx: FxFrameContext): readonly FxProductId[] {
    return NO_NEEDS;
  }

  reason(ctx: FxFrameContext): string | null {
    if (this.inputs === null) return 'the scene target carries no see-through layer';
    // (Never through `enabled`: a report read would count as the chain asking, and set the fans to work. Unasked, the chain's own words say why.)
    return !raysAsked() || this.stands(ctx) ? null : 'the thin rays and the long ones are off, or no sun throws a shadow here';
  }

  prepare(ctx: FxFrameContext): void {
    const u = this.inputs;
    if (!u) return;
    u.p0.x = ctx.near;
    u.p0.y = ctx.far;
    u.p0.z = ctx.inside ? 1 : 0;
    u.p1.x = ctx.tanHalfFov.x;
    u.p1.y = ctx.tanHalfFov.y;
    const t = u.turn.elements;
    const m = ctx.camera.matrixWorld.elements;
    t[0] = m[0];
    t[1] = m[1];
    t[2] = m[2];
    t[3] = m[4];
    t[4] = m[5];
    t[5] = m[6];
    t[6] = m[8];
    t[7] = m[9];
    t[8] = m[10];
  }

  render(ctx: FxFrameContext, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget | null): boolean {
    const u = this.inputs;
    if (!u || this.g === null || output === null) return false;
    // (Asked here, once the clouds' own pass has had its turn this frame.)
    u.p0.w = CLOUD_DRAW.drew ? 1 : 0;
    if (u.p1.z !== input.width || u.p1.w !== input.height) {
      u.p1.z = input.width;
      u.p1.w = input.height;
    }
    u.input.value = input.texture;
    const r = ctx.renderer as Any;
    r.setRenderTarget(output);
    r.render(this.g.mesh, FX_CAMERA);
    return true;
  }

  setSize(): void {}

  materials(): FxWarmItem[] {
    const g = this.made();
    return g ? [{ material: g.material, object: g.mesh, where: 'target' }] : NO_ITEMS;
  }

  dispose(): void {
    this.g?.material.dispose();
    this.g = null;
  }
}

const NO_NEEDS: readonly FxProductId[] = [];
const NO_ITEMS: FxWarmItem[] = [];
