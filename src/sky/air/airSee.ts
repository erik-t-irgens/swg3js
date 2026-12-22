// The see-through layer (the GPU port's pass 2, wave 1; the design's 2.2): a third output of the effects' scene target under
// our sky, so the haze pass can haze a solid pixel at its own distance and leave what is drawn in front of it as it hazed
// itself (`airHazeMath.ts` says the rule; this is its graph and its blends).
//
// It rides the motion output's multi-output node (`motion.ts`'s `motionMrt`, which hands these in): the colour target's own
// entry (`fx.scene`, the name `PostFX` gives it) is taken here, since three merges the renderer's node over a material's own
// colour (`NodeMaterial.setup`'s `mrt({ [name]: output }).merge(rendererMRT)`); and the layer's (`see`). Both are worked out
// per build from the classic material three keys the draw on (`builder.material`) and from whether the target drawn into
// carries the layer: a target without it (SWG's sky, the motion off) draws the colour exactly as before. Each output's blend
// is read as three makes the pipeline (`patchMotion.ts` hands the material's kind in `PIPELINE_NOW.see`): the material's own
// for the colour, and for the layer the kind's rule (`SEE_BLENDS`). Both the kind and the material's blending are in three's
// pipeline key, so two draws three takes for one pipeline never want the layer blended two ways.
//
// Row 16e (5 December): a fourth output beside the layer, its world share (`seeWorld`): the layer's light taken to nought unless the
// material is the world's see-through surface (`SEE_WORLD`, the water), which the clouds' composite takes back down to what gets
// through a cloud in front. The see-through wave (20 December): its alpha is the nearest see-through thing's 1/d in kilometres, kept
// by a `max`, which the composite splits the cloud at (`SEE_WORLD_BLENDS` says how its colour keeps row 16e's rule with an alpha that
// carries a distance). Its blends are read off the same kind and the mark, both of which key the pipeline (the mark through the
// program it builds), so it adds nothing to three's pipeline key but the target's fourth format.
//
// Nothing here is loaded on the WebGL path.

import * as THREE from 'three';
import { BlendMode, Node } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { SEE_DIST_LEAST, SEE_DIST_NEAREST_M, SEE_HULL, covers, intoLayer, isSeeInside, isSeePerson, isSeeWorld, layerKindOf, timesAlpha, type SeeKind } from './airHazeMath.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { float, length, max, output, positionView, renderGroup, select, uniform, vec3, vec4 } = TSL as Any;

/** The layer's texture's name in the scene target (`gpuChainPasses.ts` names its third texture so). */
export const SEE_NAME = 'see';

/** Row 16e: the layer's world share's texture's name in the scene target (its fourth, `gpuChainPasses.ts`). */
export const SEE_WORLD_NAME = 'seeWorld';

/** What the layer has done, for `__debug.sky()` and the tests (row 16e: `world`, the world share's builds that carried light). */
export const SEE_STATS = { built: { solid: 0, over: 0, overPremultiplied: 0, add: 0, addPremultiplied: 0, keep: 0 } as Record<SeeKind, number>, targets: 0, world: 0, worldTargets: 0 };

/** Whether the target a build draws into carries the layer. */
export function buildsLayer(builder: Any): boolean {
  const t = builder?.renderer?.getRenderTarget?.();
  const tex = t?.textures as THREE.Texture[] | undefined;
  if (!tex) return false;
  for (let i = 0; i < tex.length; i++) if (tex[i].name === SEE_NAME) return true;
  return false;
}

/** Whether the scene three draws is a building's rooms' own (its proxy scene is marked `userData.swgRoomsPass`, `passScenes.ts`). */
function roomsDrawn(f: Any): boolean {
  return f.scene?.userData?.swgRoomsPass === true;
}

/**
 * The sign a solid pixel writes into the layer's alpha: minus in a building's rooms pass, so the haze pass knows a room's solid pixel;
 * plus everywhere else (but on a ship's inside and on a person, `solidSign` below). In the shared render group, written once a render
 * call from the scene three draws.
 */
let ROOM_SIGN: Any = null;
function roomSign(): Any {
  if (!ROOM_SIGN) ROOM_SIGN = uniform(1).setGroup(renderGroup).onRenderUpdate((f: Any) => (roomsDrawn(f) ? -1 : 1));
  return ROOM_SIGN;
}

/** A person's sign (`SEE_PERSON`), written as the rooms' is: minus one while the camera is inside a hull (`SEE_HULL`), else the rooms' sign. */
let PERSON_SIGN: Any = null;
function personSign(): Any {
  if (!PERSON_SIGN) PERSON_SIGN = uniform(1).setGroup(renderGroup).onRenderUpdate((f: Any) => (SEE_HULL.inside || roomsDrawn(f) ? -1 : 1));
  return PERSON_SIGN;
}

/**
 * The sign a solid's pixel writes (the cabin wave): minus one, a constant, for a material marked as a ship's inside (`SEE_INSIDE`), the
 * person's above for a person and what they hold (`SEE_PERSON`), the rooms' sign for every other. Both marks are in three's key, so a
 * marked material builds its own program.
 */
function solidSign(builder: Any): Any {
  return isSeeInside(builder.material) ? -1 : isSeePerson(builder.material) ? personSign() : roomSign();
}

/** The colour target's own output: nought with the draw's alpha for a kind that goes into the layer, else the colour as ever. */
class SeeColourNode extends Node {
  static get type(): string {
    return 'SwgSeeColourNode';
  }
  constructor() {
    super('vec4');
  }
  setup(builder: Any): Any {
    if (!buildsLayer(builder)) return output;
    // Pass 3, wave 2 (maker B): a draw at infinity (`SKY_BEHIND`) keeps its colour, behind the clouds.
    const k = layerKindOf(builder.material);
    if (!intoLayer(k)) return output;
    return vec4(0, 0, 0, vec4(output).a);
  }
}

/** The layer's own output: a see-through kind's light, premultiplied, with its alpha; a solid's (0, 0, 0, ±1); else nothing. */
class SeeLayerNode extends Node {
  static get type(): string {
    return 'SwgSeeLayerNode';
  }
  constructor() {
    super('vec4');
  }
  setup(builder: Any): Any {
    const k = layerKindOf(builder.material);
    SEE_STATS.built[k]++;
    if (k === 'solid') return vec4(0, 0, 0, solidSign(builder));
    if (!intoLayer(k)) return vec4(0, 0, 0, 0);
    const o = vec4(output);
    return vec4(timesAlpha(k) ? o.rgb.mul(o.a) : o.rgb, o.a);
  }
}

/**
 * The see-through wave: what a draw that is not the world's writes into the share's alpha (`airHazeMath.ts`' `seeInvOf`, the same
 * rule): its 1/d in kilometres, d its own distance (`positionView`'s length, the one the haze hazes it at, held to 5 cm at least), where
 * it stands for more than `SEE_DIST_LEAST` of its pixel (an over kind's alpha; an added kind's brightest channel times its alpha, or
 * alone where it is premultiplied), else nought.
 */
function seeInvNode(k: SeeKind, o: Any): Any {
  const bright = max(o.r, max(o.g, o.b));
  const cover = covers(k) ? o.a : k === 'add' ? bright.mul(o.a) : bright;
  return select(cover.greaterThan(SEE_DIST_LEAST), float(1000).div(max(length(positionView), SEE_DIST_NEAREST_M)), float(0));
}

/**
 * Row 16e: the layer's world share (`airHazeMath.ts`' `worldShareIn`): the world's see-through surface (`SEE_WORLD`, the water) writes
 * its light as the layer holds it, with its alpha for its own blend (which leaves the share's alpha as it is: the water reads as past
 * every cloud). The see-through wave: any other see-through draw writes nought of its light but what it lets through (its alpha, for an
 * over kind's blend) and its distance in the alpha (`seeInvNode`); a solid writes nought, what the share is cleared to. Blended by
 * `SEE_WORLD_BLENDS`. (The cabin wave's inside sign is the layer's own alpha alone.)
 */
class SeeWorldNode extends Node {
  static get type(): string {
    return 'SwgSeeWorldNode';
  }
  constructor() {
    super('vec4');
  }
  setup(builder: Any): Any {
    const k = layerKindOf(builder.material);
    // A solid or a kept kind writes nought (a solid is not `intoLayer`'s).
    if (!intoLayer(k)) return vec4(0, 0, 0, 0);
    const o = vec4(output);
    if (!isSeeWorld(builder.material)) return vec4(vec3(covers(k) ? o.a : 0), seeInvNode(k, o));
    SEE_STATS.world++;
    return vec4(timesAlpha(k) ? o.rgb.mul(o.a) : o.rgb, o.a);
  }
}

/** The multi-output entries the motion node takes in (`motionMrt`): the colour target's, the layer's and its world share's. */
export function seeOutputs(colourName: string): Record<string, Any> {
  return { [colourName]: new SeeColourNode(), [SEE_NAME]: new SeeLayerNode(), [SEE_WORLD_NAME]: new SeeWorldNode() };
}

/** A blend of one rule for an output's colour and one for its alpha (added, or `eqA`). */
function blend(src: number, dst: number, srcA: number, dstA: number, eqA: number = THREE.AddEquation): Any {
  const b = new BlendMode(THREE.CustomBlending) as Any;
  b.blendSrc = src;
  b.blendDst = dst;
  b.blendEquation = THREE.AddEquation;
  b.blendSrcAlpha = srcA;
  b.blendDstAlpha = dstA;
  b.blendEquationAlpha = eqA;
  return b;
}

/**
 * The layer's blend by kind: over (its light plus what is there times one less its alpha; the alpha's size likewise), added
 * (its light plus what is there; the alpha kept), kept (nothing changes), and a solid's overwrite.
 */
export const SEE_BLENDS: Readonly<Record<SeeKind, Any>> = {
  solid: new BlendMode(THREE.NoBlending),
  over: blend(THREE.OneFactor, THREE.OneMinusSrcAlphaFactor, THREE.ZeroFactor, THREE.OneMinusSrcAlphaFactor),
  overPremultiplied: blend(THREE.OneFactor, THREE.OneMinusSrcAlphaFactor, THREE.ZeroFactor, THREE.OneMinusSrcAlphaFactor),
  add: blend(THREE.OneFactor, THREE.OneFactor, THREE.ZeroFactor, THREE.OneFactor),
  addPremultiplied: blend(THREE.OneFactor, THREE.OneFactor, THREE.ZeroFactor, THREE.OneFactor),
  keep: blend(THREE.ZeroFactor, THREE.OneFactor, THREE.ZeroFactor, THREE.OneFactor),
};

/** The layer's blend for the pipeline three is making now (the material's kind, handed in by the patch). */
export function seeBlendOf(kind: SeeKind): Any {
  return SEE_BLENDS[kind];
}

/**
 * The see-through wave: the world share's blends for a draw that is not the world's. Its colour keeps row 16e's rule (no light of its
 * own, what is there times one less its alpha where it covers), its alpha the larger of what is there and its 1/d (`max`, one and one,
 * WebGPU's only factors for it, as the motion's reactive mark: `motion.ts`' `KEEP_BEHIND`). A blend's colour rule can read only the
 * source's own alpha, which here carries the distance, so an over kind takes what it lets through from its colour instead: it writes
 * (a, a, a) and blends as nought times that plus what is there times one less that, channel by channel (`OneMinusSrcColor`), the layer's
 * over rule (`SEE_BLENDS.over` with its light nought) to the bit. An added kind keeps the colour (nought and one); a solid overwrites the
 * share with nought (its clear); a kept kind changes nothing.
 */
export const SEE_WORLD_BLENDS: Readonly<Record<SeeKind, Any>> = {
  solid: new BlendMode(THREE.NoBlending),
  over: blend(THREE.ZeroFactor, THREE.OneMinusSrcColorFactor, THREE.OneFactor, THREE.OneFactor, THREE.MaxEquation),
  overPremultiplied: blend(THREE.ZeroFactor, THREE.OneMinusSrcColorFactor, THREE.OneFactor, THREE.OneFactor, THREE.MaxEquation),
  add: blend(THREE.ZeroFactor, THREE.OneFactor, THREE.OneFactor, THREE.OneFactor, THREE.MaxEquation),
  addPremultiplied: blend(THREE.ZeroFactor, THREE.OneFactor, THREE.OneFactor, THREE.OneFactor, THREE.MaxEquation),
  keep: blend(THREE.ZeroFactor, THREE.OneFactor, THREE.ZeroFactor, THREE.OneFactor),
};

/** The world's own over draw into the share: its light as the layer's over rule, the share's alpha left as it is (nought and one). */
const SEE_WORLD_OWN_OVER = blend(THREE.OneFactor, THREE.OneMinusSrcAlphaFactor, THREE.ZeroFactor, THREE.OneFactor);

/**
 * ...and for the world's own draws (`SEE_WORLD`, the water; its own program in three's key, so its own pipeline): its light blended
 * as the layer blends it (row 16e's rule, its alpha that rule's factor), the share's alpha left as it is, so the water reads as past
 * every cloud. The layer's own blends but for an over kind's alpha, which the layer takes down by one less the draw's and the share
 * keeps (three keys no pipeline on the multi-output node's blends, so a blend shared with the layer's builds nothing more).
 */
export const SEE_WORLD_OWN_BLENDS: Readonly<Record<SeeKind, Any>> = { ...SEE_BLENDS, over: SEE_WORLD_OWN_OVER, overPremultiplied: SEE_WORLD_OWN_OVER };

/** The world share's blend for the pipeline three is making now (the material's kind and its mark, handed in by the patch). */
export function seeWorldBlendOf(kind: SeeKind, world: boolean): Any {
  return world ? SEE_WORLD_OWN_BLENDS[kind] : SEE_WORLD_BLENDS[kind];
}

/** Each scene target's colour texture to its layer, for the haze pass. */
const layerOf = new WeakMap<object, THREE.Texture>();
/** Row 16e: each scene target's colour texture to its layer's world share, for the clouds' composite. */
const worldOf = new WeakMap<object, THREE.Texture>();

/**
 * A new chain's scene target made with the layer (`GpuChain.sceneTarget`): its third texture named for the node's output, and
 * (row 16e) its fourth, where it has one, for the world share's.
 */
export function markSeeTarget(t: THREE.RenderTarget): void {
  const s = t.textures[2];
  s.name = SEE_NAME;
  s.minFilter = THREE.NearestFilter;
  s.magFilter = THREE.NearestFilter;
  s.generateMipmaps = false;
  layerOf.set(t.texture, s);
  SEE_STATS.targets++;
  const w = t.textures[3];
  if (!w) return;
  w.name = SEE_WORLD_NAME;
  w.minFilter = THREE.NearestFilter;
  w.magFilter = THREE.NearestFilter;
  w.generateMipmaps = false;
  worldOf.set(t.texture, w);
  SEE_STATS.worldTargets++;
}

/** The layer beside a scene target's colour texture, or null (no layer: SWG's sky, or the motion off). */
export function seeTextureOf(colour: THREE.Texture | null): THREE.Texture | null {
  return colour ? (layerOf.get(colour) ?? null) : null;
}

/** Row 16e: the layer's world share beside a scene target's colour texture, or null (no layer, or a target made with three outputs). */
export function seeWorldTextureOf(colour: THREE.Texture | null): THREE.Texture | null {
  return colour ? (worldOf.get(colour) ?? null) : null;
}
