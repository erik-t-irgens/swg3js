// The lamps' light on the picture: the glow a lamp makes in the haze before you, and the lamp itself, for every lamp the world's record gives
// this frame (`world/lamps/lamps.ts`, handed over by `LAMP_FEED`). A pass of its own, since both end at what stands behind or before them, which a
// thing drawn in the scene cannot ask. It adds light into the picture and takes none, after the haze and the clouds and before the smoothing over
// frames, which steadies both with everything else.
//
// **The air's light** is worked out and not a picture (`sky/air/lampAir.ts`): along each line of sight, from the eye to whatever stands in it. It is
// soft everywhere but where something stands in it, so it is worked at a quarter of the picture each way, twice: as far as the nearest thing in
// each four by four pixels, and as far as the farthest. Laid on, a pixel takes of the four such places round it those its own distance belongs to,
// and between their two lights by that distance, so a post keeps its edge before a glow and a wall takes what the air before it holds.
//
// Three rules put right what that sum does not know:
//   - the air before a thing that is nearer than the lamp is lit only as far as the lamp is seen past it, so nothing glows through a wall, a
//     floor or a closed door;
//   - a glow ends where its light falls under what an eye can tell, and that much is taken off all of it, so it runs to nought and has no edge;
//   - what is seen through a window, smoke or a canopy is as much dimmer as that lets through (`airSee.ts`), and a lamp under a cloud, looked at
//     from over it, as the cloud does.
//
// **The lamp itself** is a round light as wide as its glass and never narrower than a pixel and a half, then as much dimmer as it was widened, so a
// far one neither flickers nor swells. It gives the light the glow is made of, held to a most the bloom can take. Close by it goes out where the
// lamp's model has glass of its own that shines (`gpuLampGlass.ts`), and that is the lamp.
//
// How strong the glow is, is told as the light shafts' is: as in air one sees `SHAFT_SIGHT_KM` through, on every world alike, and no more in air
// that is hazier than that already, which glows by its own haze: more in a fog, less over a clear one.
//
// Its four programs and its pictures are made with the chain's others. By day it does not run where nothing burns, and where only blinking lights,
// rooms' lamps and far fires do it draws those and no air (`LampShow.glows`).

import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { FxFrameContext } from '../fx/context.ts';
import { FX_CAMERA, NO_PRODUCTS, type FxPass, type FxWarmItem } from '../fx/pass.ts';
import type { FxProductId, FxSettings } from '../fxRegistry.ts';
import { AIR } from '../../sky/air/airApi.ts';
import { F, KOSCHMIEDER } from '../../sky/air/airParams.ts';
import { seeTextureOf, seeWorldTextureOf } from '../../sky/air/airSee.ts';
import { SHAFT_SIGHT_KM } from '../../sky/air/airShafts.ts';
import { notFinite } from '../../sky/air/hazeRead.ts';
import { LAMP_AIR_TABLE, LAMP_FEED, lampAirPlaceNode, lampAirRow, lampAirTable, lampAirUv } from '../../sky/air/lampAir.ts';
import { CLOUD_TRACE } from '../../sky/clouds/cloudMarch.ts';
import { CLOUD_DRAW, CLOUD_FEED } from '../../sky/clouds/cloudTune.ts';
import { eyeGlowNode } from '../../sky/exposure/eyeBuffer.ts';
import { LAMP_ROW } from '../../world/lamps/lamps.ts';
import { LAMP_PLACES, LAMP_TUNE } from '../../world/lamps/lampTune.ts';
import { chainMaterial, graph, storedOf, traceFallback, type ChainGraph } from './gpuChain.ts';
import { liveTexture } from './gpuGround.ts';
import { addOne, viewZOf } from './gpuSsao.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Discard, Fn, If, abs, attribute, clamp, cross, dot, float, floor, fract, ivec2, length, max, min, mix, normalize, outputStruct, positionGeometry, renderGroup, screenCoordinate, select, smoothstep, sqrt, struct, texture, uniform, uv, varyingProperty, vec2, vec3, vec4 } = TSL as Any;

export const LAMP_NUMBERS = {
  /**
   * A street lamp's light, in the picture's own units (1 is white) times metres squared: what lights the ground three and a half metres under it
   * to a middling grey. The glow in the air and the light of a lamp too small to see as anything but a point both follow from it.
   */
  light: 30,
  /** A small blinking light's, as a share of a street lamp's. */
  small: 0.12,
  /** The brightest a lamp itself is drawn: well past white, so that the bloom takes it and it reads as a light and not as a white spot, and no more, or its bloom would fill a street. */
  most: 8,
  /** The least light of a glow an eye can tell on a dark picture: its reach is where it falls to this. */
  least: 0.0012,
  /** The least that is laid on: a sixth of that, so the last of a glow's tail is left where nobody can tell the step. */
  leave: 0.0002,
  /** Metres a glow reaches at the most: in a thick fog it would be found all over the picture, and there it is as even as the fog. */
  reach: 60,
  /** Pixels of the scene each way to one of the quarter pictures. */
  part: 4,
  /** How far out of its glass's middle the light of a lamp runs, in the glass's own radii. */
  soft: 3,
  /** How much brighter its middle stands over the rest of it: 0 is a disc that merely fades at its edge. */
  peak: 4,
  /** The narrowest a lamp is drawn, in pixels from its middle to where its light ends, and the narrowest its glow's middle, in the quarter picture's. */
  narrow: 3,
  narrowGlow: 1.2,
  /** Pixels across the glass at which the drawn lamp begins to give way to the model's own shining glass, and where all of it that goes has gone. */
  glassFrom: 3,
  glassTo: 12,
  /** The share of it that stays: the shine about the bright part, behind the panes that stand round it. */
  glassLeft: 0.06,
  /** Metres a thing may stand before a lamp's middle and not hide it: its own housing, and more of it farther off, where the housing is a pixel. */
  own: 0.2,
  ownFar: 0.5,
  /** The distance kept where nothing stands (`airHaze.ts`' own, which a half float holds). */
  sky: 60000,
} as const;
const N = LAMP_NUMBERS;

/** `x`, or `other` where it is no number: one such would spread over the whole picture in the smoothing over frames. */
const finite = (x: Any, other: number): Any => select(notFinite(x, TSL), float(other), x);

// ---------------------------------------------------------------- what the frame hands over

/** What the graphs read, each kept by the pass and written in place. */
export interface LampInputs {
  depth: THREE.Texture;
  see: THREE.Texture;
  seeWorld: THREE.Texture;
  reversed: boolean;
  /** (near, far, 1 while the camera stands in a building, 1 under water). */
  p0: THREE.Vector4;
  /** The view's own shape, read off the frame's projection with the smoothing's nudge in it: a place (x, y) of the screen looks along ((x + z) / X, (y + w) / Y, -1), and this is (1/X, 1/Y, z, w). */
  p1: THREE.Vector4;
  /** (the quarter pictures' width and height, the scene's). */
  size: THREE.Vector4;
  /** The camera's right, up and back in the world, and in each fourth how far the eye the rows are told from lies along it. */
  right: THREE.Vector4;
  up: THREE.Vector4;
  back: THREE.Vector4;
  /** (the haze a glow is told as in, per metre; the share of a place's own haze it takes; the share of light a haze sends on; the whole of the table). */
  haze: THREE.Vector4;
  /** (1 while the air draws, 1 while clouds stand between the eye and the land, how bright the lamps themselves are, nothing). */
  how: THREE.Vector4;
}

export function lampInputs(depth: THREE.Texture, see: THREE.Texture, seeWorld: THREE.Texture, reversed: boolean): LampInputs {
  // Each field begun as a fraction: one begun as a whole number boxes every fraction written into it after.
  const v = (): THREE.Vector4 => new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  return { depth, see, seeWorld, reversed, p0: v(), p1: v(), size: v(), right: v(), up: v(), back: v(), haze: v(), how: v() };
}

/** The table on the card: one picture for the session, written again where a world's haze throws light another way. */
class AirPicture {
  readonly texture: THREE.DataTexture;
  /** How strongly forward the haze it stands for throws light. */
  g = 0.5;
  private readonly bits: Uint16Array;

  constructor() {
    this.bits = new Uint16Array(LAMP_AIR_TABLE.width * LAMP_AIR_TABLE.height);
    this.texture = new THREE.DataTexture(this.bits, LAMP_AIR_TABLE.width, LAMP_AIR_TABLE.height, THREE.RedFormat, THREE.HalfFloatType);
    this.texture.name = 'fx.gpu.lamps.air';
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
  }

  /** Written for a haze of `g`; back comes the whole of its first row, which a glow's reach is told by. */
  write(g: number): number {
    this.g = g;
    const f = lampAirTable(g);
    for (let i = 0; i < f.length; i++) this.bits[i] = THREE.DataUtils.toHalfFloat(f[i]);
    this.texture.needsUpdate = true;
    return f[LAMP_AIR_TABLE.width - 1];
  }
}

// ---------------------------------------------------------------- the pictures the pass works in

/** The three quarter pictures: how near and how far each place's pixels lie, and the light as far as each. A pixel until the first lamp burns. */
export class LampPictures {
  readonly depths: THREE.RenderTarget;
  readonly light: THREE.RenderTarget;

  constructor() {
    const o = { depthBuffer: false, stencilBuffer: false, samples: 0, generateMipmaps: false } as const;
    this.depths = new THREE.RenderTarget(1, 1, { ...o, type: THREE.FloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.depths.texture.name = 'fx.gpu.lamps.depths';
    this.light = new THREE.RenderTarget(1, 1, { ...o, type: THREE.HalfFloatType, count: 2, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.light.textures[0].name = 'fx.gpu.lamps.near';
    this.light.textures[1].name = 'fx.gpu.lamps.far';
  }

  size(width: number, height: number): void {
    if (this.depths.width === width && this.depths.height === height) return;
    this.depths.setSize(width, height);
    this.light.setSize(width, height);
  }

  dispose(): void {
    this.depths.dispose();
    this.light.dispose();
  }
}

// ---------------------------------------------------------------- the words the graphs share

const ref = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
/** A picture one and the same for the chain's life. (Made with a place in it: made with none, three hands every read a matrix to turn its place by.) */
const picture = (t: THREE.Texture): Any => texture(t, vec2(0));

/** The frame's numbers as nodes, one set a graph. */
function frameOf(u: LampInputs): Record<'p0' | 'p1' | 'size' | 'right' | 'up' | 'back' | 'haze' | 'how', Any> {
  return { p0: ref(u.p0), p1: ref(u.p1), size: ref(u.size), right: ref(u.right), up: ref(u.up), back: ref(u.back), haze: ref(u.haze), how: ref(u.how) };
}
type Frame = ReturnType<typeof frameOf>;

/** The way a place of the screen looks, a metre deep: `at` its place from the picture's upper left corner, 0 to 1. */
const lookAt = (f: Frame, at: Any): Any => vec3(at.x.mul(2).sub(1).add(f.p1.z).mul(f.p1.x), float(1).sub(at.y.mul(2)).add(f.p1.w).mul(f.p1.y), -1);

/** A pixel of the quarter pictures from one of the scene's, and the share of them the scene lies over: under 1 where its width or height is no whole number of fours. */
const quarter = (px: Any): Any => px.div(N.part);
const covers = (f: Frame): Any => f.size.zw.div(f.size.xy.mul(N.part));

/** Metres to what a depth stands for along a look a metre deep, `N.sky` where nothing stands. */
function wayTo(u: LampInputs, f: Frame, d: Any, look: Any): Any {
  const none = u.reversed ? d.lessThanEqual(0) : d.greaterThanEqual(1);
  return select(none, float(N.sky), min(viewZOf(d, f.p0.x, f.p0.y, u.reversed).mul(length(look)), N.sky));
}

/**
 * A lamp's row, and what every graph makes of it in its vertex stage: where it stands from the eye in the view's own ways, how far off, where on
 * the screen (rows from the top, 0 to 1), and what the air and a cloud before it let through of its light.
 */
function lampSeen(f: Frame, trace: Any, part: Any): { at: Any; far: Any; screen: Any; ahead: Any; through: Any; glass: Any; light: Any; air: Any } {
  const row = attribute('lampAt', 'vec4');
  const light = attribute('lampLight', 'vec4');
  const air = attribute('lampAir', 'vec4');
  const from = vec4(row.xyz, 1).toVar('swgLampFrom');
  const at = vec3(dot(from, f.right), dot(from, f.up), dot(from, f.back)).toVar('swgLampP');
  const far = max(length(at), 1e-3).toVar('swgLampD');
  const deep = max(at.z.negate(), 1e-3).toVar('swgLampZ');
  const ndc = vec2(at.x.div(deep).div(f.p1.x).sub(f.p1.z), at.y.div(deep).div(f.p1.y).sub(f.p1.w)).toVar('swgLampNdc');
  const held = clamp(ndc, vec2(-1), vec2(1)).toVar('swgLampHeld');
  // The haze's own share as far as the lamp, by the place on the screen it stands at (or the edge nearest it). The card asks each frame by which rule the
  // volume's slices were laid: these four programs are built once, and the light shafts' rule comes and goes with the quality and the menu's switches.
  const clear = select(f.how.x.greaterThan(0.5), clamp(finite(AIR.tables!.hazeAt(held, far).a, 1), 0, 1), float(1)).toVar('swgLampClear');
  const screen = vec2(held.x.mul(0.5).add(0.5), float(0.5).sub(held.y.mul(0.5))).toVar('swgLampAt');
  const cloud = select(f.how.y.greaterThan(0.5), clamp(trace.sample(min(screen.mul(part.xy), part.zw)).level(0).w, 0, 1), float(1));
  return { at, far, screen: ndc, ahead: at.z.lessThan(-0.05), through: clear.mul(cloud).toVar('swgLampThrough'), glass: max(row.w, 0.01), light, air };
}

/** Metres a thing may stand before a lamp's middle and still be its own housing. */
const housing = (far: Any): Any => min(far.mul(0.004).add(N.own), N.ownFar);

// ---------------------------------------------------------------- the four graphs

/** How near and how far the four by four pixels under each place of the quarter picture lie. */
export function lampDepthGraph(u: LampInputs): ChainGraph {
  const m = chainMaterial('fx.gpu.lamps.depths');
  const f = frameOf(u);
  const depth = picture(u.depth);
  m.fragmentNode = Fn(() => {
    const first = floor(screenCoordinate.xy).mul(N.part).toVar('swgLampFirst');
    const last = f.size.zw.sub(1);
    const most = float(0).toVar('swgLampMost');
    const least = float(1).toVar('swgLampLeast');
    for (let j = 0; j < N.part; j++) {
      for (let i = 0; i < N.part; i++) {
        const d = float(depth.load(ivec2(min(first.add(vec2(i, j)), last))).x).toVar(`swgLampD${j}${i}`);
        most.assign(max(most, d));
        least.assign(min(least, d));
      }
    }
    const look = lookAt(f, first.add(N.part / 2).div(f.size.zw)).toVar('swgLampLook');
    const a = wayTo(u, f, u.reversed ? most : least, look);
    const b = wayTo(u, f, u.reversed ? least : most, look);
    return vec4(a, b, 0, 1);
  })();
  return graph(m, 1, { uniforms: f, textures: { depth } });
}

const TWO = struct({ near: 'vec4', far: 'vec4' });

/** A square of four corners, one for every lamp. */
export function lampSquares(rows: THREE.InstancedInterleavedBuffer): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  ['lampAt', 'lampLight', 'lampAir'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(rows, 4, i * 4)));
  g.instanceCount = 0;
  return g;
}

/** A lamp graph's material: nothing of the scene's, its light added to what stands there. */
function lampMaterial(name: string): NodeMaterial {
  const m = chainMaterial(name);
  m.side = THREE.DoubleSide;
  m.transparent = true;
  addOne(m);
  return m;
}

function lampGraph(m: NodeMaterial, squares: THREE.BufferGeometry, textures: Record<string, Any>, uniforms: Record<string, Any>): ChainGraph {
  const mesh = new THREE.Mesh(squares, m);
  mesh.name = m.name;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.userData.gpuChain = true;
  return { material: m, mesh, textures: Object.keys(textures).length, parts: { uniforms, textures } };
}

/** The light in the air, a square a lamp as wide as its glow reaches: as far as the nearest thing at each place of the quarter picture, and as far as the farthest. */
export function lampAirGraph(u: LampInputs, squares: THREE.BufferGeometry, air: THREE.Texture, depths: THREE.Texture): ChainGraph {
  const m = lampMaterial('fx.gpu.lamps.glow');
  // Two outputs, handed out as the edge smoothing's are (`taaGraphs.ts`).
  (m as Any).swgRawOut = true;
  const f = frameOf(u);
  const table = picture(air);
  const near = picture(depths);
  const trace = liveTexture(CLOUD_TRACE, traceFallback());
  const part = ref(CLOUD_TRACE.part);
  // Of a lamp, for every pixel of its square: where it is and its narrowest, squared; its light and where that ends; how far it is seen, what a metre of the haze by it takes, and how near it is.
  const vAt = varyingProperty('vec4', 'swgLampVAt');
  const vLight = varyingProperty('vec4', 'swgLampVLight');
  const vMore = varyingProperty('vec4', 'swgLampVMore');
  m.vertexNode = Fn(() => {
    const L = lampSeen(f, trace, part);
    // A metre of haze that sends light on: as much as in the air it is told as in, or the place's own where that is more.
    const own = max(L.air.x, 0).div(1000).toVar('swgLampOwn');
    const sends = max(f.haze.x, own.mul(f.haze.y)).mul(f.haze.z);
    const strong = sends.mul(L.through).mul(L.light.w).mul(L.air.y).mul(2 * N.light).toVar('swgLampStrong');
    const wide = L.far.mul(f.p1.y).mul(2 * N.narrowGlow).div(f.size.y);
    const r2 = L.glass.mul(L.glass).add(wide.mul(wide)).toVar('swgLampR2');
    const reach = sqrt(min(strong.mul(f.haze.w).div(N.least), N.reach).pow(2).add(r2)).toVar('swgLampReach');
    vAt.assign(vec4(L.at, r2));
    vLight.assign(vec4(L.light.rgb.mul(strong), float(1).div(reach)));

    // How much of the lamp is seen past what stands before it: eight looks round its glass, at the farthest thing each place of the quarter picture holds.
    const eye = quarter(vec2(L.screen.x.mul(0.5).add(0.5), float(0.5).sub(L.screen.y.mul(0.5))).mul(f.size.zw)).toVar('swgLampPx');
    const round = max(L.glass.div(L.far).div(f.p1.y).mul(f.size.y).mul(0.5), 0.75).toVar('swgLampRound');
    const seen = float(0).toVar('swgLampSeen');
    const behind = L.far.sub(housing(L.far)).toVar('swgLampBehind');
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * Math.PI) / 4;
      const p = clamp(floor(eye.add(vec2(Math.cos(a), Math.sin(a)).mul(round))), vec2(0), f.size.xy.sub(1));
      seen.addAssign(select(near.load(ivec2(p)).y.greaterThan(behind), float(1 / 8), float(0)));
    }
    vMore.assign(vec4(select(L.ahead, seen, float(1)), own, float(1000).div(max(L.far, 0.5)), 0));

    // The square: across the way to the lamp, as wide as every line that passes it within the reach; all of the picture where the eye stands in the glow or close by.
    const way = L.at.div(L.far).toVar('swgLampWay');
    const side = normalize(cross(select(abs(way.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0)), way)).toVar('swgLampSide');
    const over = cross(way, side);
    const half = reach.mul(L.far).div(sqrt(max(L.far.mul(L.far).sub(reach.mul(reach)), 1e-6))).toVar('swgLampHalf');
    const p = L.at.add(side.mul(positionGeometry.x.mul(half))).add(over.mul(positionGeometry.y.mul(half))).toVar('swgLampCorner');
    const w = p.z.negate();
    // (Held to the picture's upper left corner, where the scene's own pixels begin.)
    const share = covers(f).toVar('swgLampCovers');
    const square = vec4(p.x.div(f.p1.x).add(p.z.mul(f.p1.z)).add(w).mul(share.x).sub(w), p.y.div(f.p1.y).add(p.z.mul(f.p1.w)).sub(w).mul(share.y).add(w), w.mul(0.5), w);
    const within = L.far.lessThan(reach.mul(1.25));
    const place = select(within, vec4(positionGeometry.xy, 0.5, 1), square).toVar('swgLampPlace');
    // A lamp with no light in the air, or behind the eye past its reach, takes no pixel.
    If(strong.lessThanEqual(0).or(within.not().and(L.at.z.greaterThan(reach))), () => {
      place.assign(vec4(2, 2, 2, 1));
    });
    return place;
  })();
  const out = Fn(() => {
    const px = ivec2(screenCoordinate.xy);
    const ends = near.load(px).xy.toVar('swgLampEnds');
    const look = normalize(lookAt(f, screenCoordinate.xy.mul(N.part).div(f.size.zw))).toVar('swgLampLine');
    const to = dot(vAt.xyz, look).toVar('swgLampTo');
    // (By the cross product: a lamp kilometres off is told to the millimetre, which the difference of two squares would lose.)
    const off = cross(vAt.xyz, look).toVar('swgLampOff');
    const h = sqrt(dot(off, off).add(vAt.w)).toVar('swgLampH');
    const much = float(1).div(h).sub(vLight.w).toVar('swgLampMuch');
    const a = vec4(0).toVar('swgLampNear');
    const b = vec4(0).toVar('swgLampFar');
    If(much.greaterThan(0), () => {
      const row = lampAirRow(vMore.y.mul(h)).toVar('swgLampRow');
      const read = (along: Any): Any => table.sample(lampAirUv(row, lampAirPlaceNode(along, h, TSL), TSL)).level(0).x;
      const from = float(read(to.negate())).toVar('swgLampF0');
      const one = float(read(ends.x.sub(to))).toVar('swgLampF1');
      const two = float(read(ends.y.sub(to))).toVar('swgLampF2');
      // Before a thing nearer than the lamp only as much as the lamp is seen past it; behind the lamp all of it, and softly from the one to the other.
      const soft = max(h, 0.5);
      const lit = (end: Any): Any => mix(vMore.x, 1, smoothstep(-1, 0, end.sub(to).div(soft)));
      const rgb = vec4(vLight.rgb, dot(vLight.rgb, vec3(0.2126, 0.7152, 0.0722)).mul(vMore.z)).mul(much).toVar('swgLampRgb');
      a.assign(rgb.mul(max(one.sub(from), 0)).mul(lit(ends.x)));
      b.assign(rgb.mul(max(two.sub(from), 0)).mul(lit(ends.y)));
    });
    return TWO(a, b);
  })().toConst();
  m.fragmentNode = outputStruct(out.get('near'), out.get('far'));
  return lampGraph(m, squares, { table, depths: near, trace }, { ...f, part });
}

/** The air's light laid on the picture: each pixel's by its own distance, and as much of it as what stands before the lamps lets through. */
export function lampLayGraph(u: LampInputs, pictures: LampPictures): ChainGraph {
  const m = chainMaterial('fx.gpu.lamps.lay');
  m.transparent = true;
  addOne(m);
  const f = frameOf(u);
  const depth = picture(u.depth);
  const see = picture(u.see);
  const world = picture(u.seeWorld);
  const ends = picture(pictures.depths.texture);
  const near = picture(pictures.light.textures[0]);
  const far = picture(pictures.light.textures[1]);
  m.fragmentNode = Fn(() => {
    const st = uv();
    const out = vec3(0).toVar('swgLayOut');
    // The far light is never under the near one, so where it is nothing there is nothing to lay, and the pixel is let go: to add nought is paid for as to add light.
    const any = far.sample(st.mul(covers(f))).level(0).toVar('swgLayAny');
    If(max(any.r, max(any.g, any.b)).greaterThan(N.leave), () => {
      const px = ivec2(st.mul(f.size.zw)).toVar('swgLayPx');
      const s = wayTo(u, f, float(depth.load(px).x), lookAt(f, st)).toVar('swgLayS');
      const q = quarter(st.mul(f.size.zw)).sub(0.5).toVar('swgLayQ');
      const cell = floor(q).toVar('swgLayCell');
      const t = fract(q).toVar('swgLayT');
      const sum = vec4(0).toVar('swgLaySum');
      const whole = float(0).toVar('swgLayWhole');
      for (let j = 0; j <= 1; j++) {
        for (let i = 0; i <= 1; i++) {
          const at = ivec2(clamp(cell.add(vec2(i, j)), vec2(0), f.size.xy.sub(1))).toVar(`swgLayAt${j}${i}`);
          const e = ends.load(at).xy.toVar(`swgLayE${j}${i}`);
          // Nought within the place's own two distances, and how far out of them else, as a share of the pixel's.
          const out1 = max(max(e.x.sub(s), s.sub(e.y)), 0).div(s);
          const w = (i ? t.x : float(1).sub(t.x)).mul(j ? t.y : float(1).sub(t.y)).add(0.001).div(out1.mul(out1).mul(4000).add(1)).toVar(`swgLayW${j}${i}`);
          // Between the two by how near, not by how far: a wall between a post and the sky is told nearly as the sky.
          const a = float(1).div(e.x);
          const k = clamp(a.sub(float(1).div(s)).div(max(a.sub(float(1).div(e.y)), 1e-7)), 0, 1);
          sum.addAssign(mix(near.load(at), far.load(at), k).mul(w));
          whole.addAssign(w);
        }
      }
      sum.divAssign(whole);
      const gone = float(see.load(px).a).toVar('swgLaySee');
      // The nearest thing one sees through, nought where there is none or it is the water's own face, against how near the lamps are whose light this is.
      const pane = world.load(px).a;
      const lamps = sum.a.div(max(dot(sum.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-9));
      const before = select(f.p0.w.greaterThan(0.5), float(1), smoothstep(0.9, 1.1, pane.div(max(lamps, 1e-6))));
      const room = gone.lessThan(0).and(f.p0.z.greaterThan(0.5));
      out.assign(select(room, vec3(0), sum.rgb.mul(mix(1, clamp(abs(gone), 0, 1), before))));
    }).Else(() => {
      Discard();
    });
    return vec4(out.mul(eyeGlowNode()).mul(storedOf()), 0);
  })();
  const textures = { depth, see, world, ends, near, far };
  return graph(m, 6, { uniforms: f, textures });
}

/** The share of an even disc's light that one drawn brighter in its middle holds: ((1 - q) / (1 + s q))² over q, the square of the way out. */
export function discHolds(s: number): number {
  return ((s + 1) * (s + 1) - 1 - 2 * (s + 1) * Math.log(s + 1)) / (s * s * s);
}

/** The lamps themselves, a small square each. */
export function lampLightGraph(u: LampInputs, squares: THREE.BufferGeometry): ChainGraph {
  const m = lampMaterial('fx.gpu.lamps.light');
  const f = frameOf(u);
  const depth = picture(u.depth);
  const see = picture(u.see);
  const world = picture(u.seeWorld);
  const trace = liveTexture(CLOUD_TRACE, traceFallback());
  const part = ref(CLOUD_TRACE.part);
  const vAt = varyingProperty('vec2', 'swgLampSAt');
  const vLight = varyingProperty('vec4', 'swgLampSLight');
  m.vertexNode = Fn(() => {
    const L = lampSeen(f, trace, part);
    // Pixels a metre covers at the lamp, and its glass from its middle to its edge.
    const pixels = f.size.w.mul(0.5).div(f.p1.y).div(L.far).toVar('swgLampPixels');
    const r = L.glass.mul(pixels).toVar('swgLampGlass');
    const wide = sqrt(r.mul(r).mul(N.soft * N.soft).add(N.narrow * N.narrow)).toVar('swgLampWide');
    // Its light over the disc it is drawn as, and never past the most, a great fire's no more than a lamp's; then as much of it as it burns with now, so a blink rises and falls as it should.
    const power = max(L.air.z, 1e-3).toVar('swgLampPower');
    const share = mix(N.small, 1, clamp(L.air.y, 0, 1)).mul(power);
    const e = pixels.mul(pixels).mul(N.light / (Math.PI * discHolds(N.peak))).div(wide.mul(wide)).mul(share).toVar('swgLampE');
    const gone = smoothstep(N.glassFrom, N.glassTo, r.mul(2)).mul(L.air.w).mul(1 - N.glassLeft);
    const bright = e.div(e.div(N.most).add(1)).mul(f.how.z).mul(L.light.w.div(power)).mul(L.through).mul(float(1).sub(gone)).toVar('swgLampBright');
    vAt.assign(positionGeometry.xy);
    vLight.assign(vec4(L.light.rgb.mul(bright), L.far));
    const place = vec4(L.screen.add(positionGeometry.xy.mul(wide).mul(2).div(f.size.zw)), 0.5, 1).toVar('swgLampPlace');
    If(L.ahead.not().or(bright.lessThanEqual(1e-5)), () => {
      place.assign(vec4(2, 2, 2, 1));
    });
    return place;
  })();
  m.fragmentNode = Fn(() => {
    const px = ivec2(screenCoordinate.xy).toVar('swgLampSPx');
    const d = float(depth.load(px).x).toVar('swgLampSD');
    const gone = float(see.load(px).a).toVar('swgLampSSee');
    const pane = float(world.load(px).a).toVar('swgLampSPane');
    // Brightest in its middle and running out softly past its glass, as a light too bright to look into does: an even disc would read as a ball.
    const q = dot(vAt, vAt).toVar('swgLampSQ');
    const k = max(float(1).sub(q), 0).div(q.mul(N.peak).add(1)).toVar('swgLampSK');
    const s = wayTo(u, f, d, lookAt(f, screenCoordinate.xy.div(f.size.zw)));
    const own = housing(vLight.w).toVar('swgLampSOwn');
    const seen = smoothstep(own.mul(-1.5), own.negate(), s.sub(vLight.w));
    const before = f.p0.w.greaterThan(0.5).or(pane.mul(vLight.w).greaterThan(1000));
    const through = select(before, clamp(abs(gone), 0, 1), float(1));
    return vec4(vLight.rgb.mul(k.mul(k).mul(seen).mul(through)).mul(eyeGlowNode()).mul(storedOf()), 0);
  })();
  return lampGraph(m, squares, { depth, see, world, trace }, { ...f, part });
}

// ---------------------------------------------------------------- the pass

/** Every pass made and not yet let go of, newest last: the console's word on what draws. */
const LIVE: GpuLampPass[] = [];

/** What `__debug.lamps()` says of the drawing. */
export function lampPassReport(): Record<string, unknown> | null {
  return LIVE.length > 0 ? LIVE[LIVE.length - 1].report() : null;
}

export class GpuLampPass implements FxPass {
  readonly id = 'lampGlow' as const;
  readonly timerLabel = 'pass:lampGlow';
  /** It adds to the picture where that stands. */
  readonly inPlace = true;
  private readonly u: LampInputs | null;
  private readonly pictures = new LampPictures();
  private readonly air = new AirPicture();
  /** The record's own rows, handed to the card as they stand. */
  private rows: THREE.InstancedInterleavedBuffer | null = null;
  private readonly range = { start: 0, count: 0 };
  private squares: THREE.InstancedBufferGeometry | null = null;
  private graphs: { depths: ChainGraph; glow: ChainGraph; lay: ChainGraph; light: ChainGraph } | null = null;
  /** What goes onto the picture itself, in one call: every call of the card's is a pass of its own, which loads the whole picture and stores it again. */
  private readonly onto = new THREE.Object3D();
  private drawn = 0;

  constructor(renderer: Any, sceneTarget: THREE.RenderTarget) {
    const see = seeTextureOf(sceneTarget.texture);
    const world = seeWorldTextureOf(sceneTarget.texture);
    this.u = see && world ? lampInputs(sceneTarget.depthTexture as THREE.Texture, see, world, renderer.reversedDepthBuffer === true) : null;
    if (this.u) this.u.haze.w = this.air.write(0.8);
    LIVE.push(this);
  }

  /** The graphs, once the air's tables and the world's record are there: made where the warm-up asks for the materials, never at a draw. */
  private make(): typeof this.graphs {
    const lamps = LAMP_FEED.lamps;
    if (this.graphs === null && this.u !== null && lamps !== null && AIR.tables !== null) {
      this.rows = new THREE.InstancedInterleavedBuffer(lamps.show.data, LAMP_ROW);
      // Every frame writes its rows anew from the first, so one range stands for good: emptied after each upload, as three does, the list's store is made again a frame.
      this.rows.updateRanges.push(this.range);
      this.rows.clearUpdateRanges = keepRange;
      this.squares = lampSquares(this.rows);
      this.graphs = {
        depths: lampDepthGraph(this.u),
        glow: lampAirGraph(this.u, this.squares, this.air.texture, this.pictures.depths.texture),
        lay: lampLayGraph(this.u, this.pictures),
        light: lampLightGraph(this.u, this.squares),
      };
      // (Named, since the timings tell one call of the card's from another by what it draws.)
      this.onto.name = 'fx.gpu.lamps.onto';
      this.onto.matrixAutoUpdate = false;
      this.onto.add(this.graphs.lay.mesh, this.graphs.light.mesh);
    }
    return this.graphs;
  }

  enabled(_ctx: FxFrameContext): boolean {
    const lamps = LAMP_FEED.lamps;
    this.drawn = 0;
    if (lamps === null || this.graphs === null) return false;
    this.follow(lamps.air);
    return lamps.show.count > 0 && ((LAMP_TUNE.glow > 0 && lamps.show.glows > 0) || LAMP_TUNE.lamp > 0);
  }

  /** The table told again where a world's haze throws light another way than the last one's, evenly to all sides (0) as well: once, as the world comes. */
  private follow(air: ArrayLike<number> | null): void {
    if (air === null) return;
    const g = Math.round(air[F.mieG] * 20) / 20;
    if (g !== this.air.g && g >= 0 && g < 1) this.u!.haze.w = this.air.write(g);
  }

  needs(_ctx: FxFrameContext): readonly FxProductId[] {
    return NO_PRODUCTS;
  }

  reason(_ctx: FxFrameContext): string | null {
    if (this.u === null) return 'the scene target carries no see-through layer';
    if (this.graphs === null) return 'waiting for the air';
    return LAMP_FEED.lamps?.show.count === 0 ? 'no lamp burns in reach' : null;
  }

  prepare(ctx: FxFrameContext): void {
    const u = this.u!;
    const lamps = LAMP_FEED.lamps!;
    u.p0.x = ctx.near;
    u.p0.y = ctx.far;
    u.p0.z = ctx.inside ? 1 : 0;
    u.p0.w = ctx.cameraSubmerged ? 1 : 0;
    const p = ctx.camera.projectionMatrix.elements;
    u.p1.x = 1 / p[0];
    u.p1.y = 1 / p[5];
    u.p1.z = p[8];
    u.p1.w = p[9];
    // The camera's own ways, and how far along each the place the rows are told from lies: taken in doubles, or a lamp far from the world's middle would jump.
    const m = ctx.camera.matrixWorld.elements;
    const eye = lamps.show.eye;
    const x = eye[0] - m[12];
    const y = eye[1] - m[13];
    const z = eye[2] - m[14];
    u.right.x = m[0];
    u.right.y = m[1];
    u.right.z = m[2];
    u.right.w = m[0] * x + m[1] * y + m[2] * z;
    u.up.x = m[4];
    u.up.y = m[5];
    u.up.z = m[6];
    u.up.w = m[4] * x + m[5] * y + m[6] * z;
    u.back.x = m[8];
    u.back.y = m[9];
    u.back.z = m[10];
    u.back.w = m[8] * x + m[9] * y + m[10] * z;
    const T = LAMP_TUNE;
    const air = lamps.air;
    u.haze.x = (KOSCHMIEDER / (SHAFT_SIGHT_KM * 1000)) * T.glow;
    u.haze.y = T.glow < 1 ? T.glow : 1;
    u.haze.z = air === null ? 0.9 : air[F.mieAlbedo];
    u.how.x = AIR.frame.on && AIR.tables !== null && AIR.tables.ready && !ctx.space ? 1 : 0;
    // A cloud stands before a lamp only where the eye is over the foot of the lowest layer; from under it the cloud is behind.
    const bands = CLOUD_FEED.bands;
    u.how.y = CLOUD_DRAW.drew && bands !== null && ctx.cameraPos.y > bands[0] ? 1 : 0;
    u.how.z = T.lamp;
  }

  render(ctx: FxFrameContext, input: THREE.WebGLRenderTarget, _output: THREE.WebGLRenderTarget | null): boolean {
    const g = this.graphs!;
    const u = this.u!;
    const r = ctx.renderer;
    const show = LAMP_FEED.lamps!.show;
    const n = show.count;
    const w = Math.ceil(input.width / N.part);
    const h = Math.ceil(input.height / N.part);
    u.size.x = w;
    u.size.y = h;
    u.size.z = input.width;
    u.size.w = input.height;
    this.squares!.instanceCount = n;
    this.range.count = n * LAMP_ROW;
    this.rows!.needsUpdate = true;
    this.drawn = n;
    // By day most of what burns has no glow to be told, and then only the lights themselves are drawn.
    const glow = LAMP_TUNE.glow > 0 && show.glows > 0;
    if (glow) {
      this.pictures.size(w, h);
      // Emptied as each is begun, which on a card that draws in tiles also spares it reading in what was there.
      const cleared = r.autoClear;
      r.getClearColor(savedColor);
      const savedAlpha = r.getClearAlpha();
      r.setClearColor(BLACK, 0);
      r.autoClear = true;
      r.setRenderTarget(this.pictures.depths as THREE.WebGLRenderTarget);
      r.render(g.depths.mesh, FX_CAMERA);
      r.setRenderTarget(this.pictures.light as THREE.WebGLRenderTarget);
      r.render(g.glow.mesh, FX_CAMERA);
      r.autoClear = cleared;
      r.setClearColor(savedColor, savedAlpha);
    }
    g.lay.mesh.visible = glow;
    g.light.mesh.visible = LAMP_TUNE.lamp > 0;
    r.setRenderTarget(input);
    r.render(this.onto, FX_CAMERA);
    return false;
  }

  setSize(_width: number, _height: number, _settings: FxSettings): void {}

  materials(): FxWarmItem[] {
    const g = this.make();
    if (g === null) return [];
    return [
      { material: g.depths.material, object: g.depths.mesh, where: 'target', into: this.pictures.depths },
      { material: g.glow.material, object: g.glow.mesh, where: 'target', into: this.pictures.light },
      { material: g.lay.material, object: g.lay.mesh, where: 'target' },
      { material: g.light.material, object: g.light.mesh, where: 'target' },
    ];
  }

  report(): Record<string, unknown> {
    return { made: this.graphs !== null, lampsDrawn: this.drawn, places: LAMP_PLACES, pictures: [this.pictures.depths.width, this.pictures.depths.height], hazeForward: this.air.g };
  }

  dispose(): void {
    const g = this.graphs;
    if (g) for (const x of [g.depths, g.glow, g.lay, g.light]) x.material.dispose();
    this.squares?.dispose();
    this.pictures.dispose();
    this.air.texture.dispose();
    const at = LIVE.indexOf(this);
    if (at >= 0) LIVE.splice(at, 1);
  }
}

function keepRange(): void {}
const BLACK = new THREE.Color(0);
const savedColor = new THREE.Color();
