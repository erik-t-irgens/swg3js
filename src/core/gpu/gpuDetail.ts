// The detail map on WebGPU (the GPU port's step 4, item 3). On WebGL it is a hook that multiplies the colour three read
// from the material's picture by the detail texture sampled at the second coordinate set (`src/world/detailMap.ts`); here
// it is the node copy's `colorNode`: the material's own colour (three's `materialColor`, picture and all) times the
// detail's colour at `uv(1)`, before three multiplies in the vertex colours and lights it. So it multiplies the diffuse
// and never the specular, the client's line.
//
// Which texture: the one `userData.swgDetail` names in the surfaces' registry (`surfaces.detailTexture`, the very lookup
// `detailWrap` hands the WebGL injection), read once an object off the material three draws, since materials whose cache
// keys are equal share one node builder state while their detail textures differ.
//
// Which copies: a material the detail's wrap went on (`DETAIL_HOOK` in its hook chain, which keys its program under
// `detail`), and only over a geometry carrying the second set (`uv1`, in the geometry's own part of the key): a material
// naming a detail map with no second set under it gets nothing, as the converter writes it on WebGL. The console's look
// switch (`__debug.gpu({ look: { detail: false } })`) selects the plain colour as a uniform, the bit of it, building
// nothing; `localStorage['swg.gpu.detail'] = '0'` leaves the part out at load.
//
// **And what is laid over a surface** (`surfaces.ts`' `SwgLayers`: ivy, moss, a second brick, the dirt), in the same place and
// under the same kind of switch (`layers`): up to four pictures after the detail, each at its own coordinate set. One program
// does for every surface that has the same pictures (`layersKind`): which set each is read at, which way round its mask is and
// how strong its dirt comes are the object's own numbers. Two limits of the card shape how:
//  - sixteen samplers for one program, of which a wall in a lit room uses nearly all: pictures read alike go through the
//    first one's sampler, so four more pictures cost one sampler (`LayerTextureNode`), as a detail map does by itself;
//  - what is handed from a corner to the points between: each picture's place is picked at the corner, so a point is handed
//    one place a picture and nothing is picked there.

import * as THREE from 'three';
import { NodeUpdateType, TextureNode } from 'three/webgpu';
import { Fn, materialColor, renderGroup, select, uniform, uv, varying, vec4 } from 'three/tsl';
import { DETAIL_HOOK, LAYERS_HOOK, layerPictures, readAlike } from '../../world/detailMap.ts';
import { chainHas } from '../../world/compileHooks.ts';
import { surfaces, type LayerSlot, type LayersRec } from '../../world/surfaces.ts';
import { GPU_LOOKS, LOOKS_AT_LOAD, type LookPart } from './looks.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The texture a material's `userData.swgDetail` names: `detailWrap`'s own lookup. */
export function detailTextureOf(material: Any): THREE.Texture | null {
  return surfaces.detailTexture(material?.userData?.swgDetail as string | undefined);
}

/** What a detail sampler holds before its first object is drawn (never sampled: every copy is built over a material that names one). */
let placeholder: THREE.Texture | null = null;
function placeholderTexture(): THREE.Texture {
  if (!placeholder) {
    placeholder = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    placeholder.colorSpace = THREE.SRGBColorSpace;
    placeholder.needsUpdate = true;
  }
  return placeholder;
}

/** The detail texture at the second coordinate set, its picture taken off the material three draws, once an object. */
export class DetailTextureNode extends (TextureNode as Any) {
  constructor() {
    super(placeholderTexture(), uv(1));
    this.updateType = NodeUpdateType.OBJECT;
    this.isDetailTextureNode = true;
  }

  setup(builder: Any): Any {
    const t = detailTextureOf(builder.material);
    if (t) this.value = t;
    return super.setup(builder);
  }

  update(frame: Any): void {
    const t = detailTextureOf(frame.material);
    if (t && this.value !== t) this.value = t;
  }
}

/** The look switch, read once a render. */
let on: Any = null;
export function detailSwitch(): Any {
  return (on ??= uniform(1).setGroup(renderGroup).onRenderUpdate(() => (GPU_LOOKS.detail ? 1 : 0)));
}

/** The colour node over a geometry with a second set: the material's colour, its rgb times the detail's, its alpha its own. */
export function detailColorNode(base: Any = materialColor): Any {
  const c = vec4(base);
  const d = new DetailTextureNode() as Any;
  return select(detailSwitch().greaterThan(0.5), vec4(c.rgb.mul(d.rgb), c.a), c);
}

// ---- What is laid over a surface ----

/** One of a layered surface's pictures, the detail map among them, off the material three draws. */
function pictureOf(material: Any, slot: LayerSlot | 'detail'): THREE.Texture | null {
  return slot === 'detail' ? detailTextureOf(material) : (surfaces.layersOf(material)?.pictures[slot] ?? null);
}

/**
 * One of the pictures laid over a surface, taken off the material three draws, once an object. The first of those read alike
 * brings the sampler; each of the others is handed that one as its `lender` and brings none: three gives a picture no sampler
 * where the texture it holds as the program is written needs none, which its stand-in is, and the line that reads the picture
 * is written here with the lender's.
 */
export class LayerTextureNode extends (TextureNode as Any) {
  constructor(slot: LayerSlot | 'detail', at: Any, lender: LayerTextureNode | null) {
    super(placeholderTexture(), at);
    this.updateType = NodeUpdateType.OBJECT;
    // Three makes one of two nodes that hold one texture as the program is written, as every stand-in here does, and as two
    // pictures of one surface may while those of the next surface drawn by it differ.
    this.mergeable = false;
    this.slot = slot;
    this.lender = lender;
  }

  setup(builder: Any): Any {
    const t = this.lender ? null : pictureOf(builder.material, this.slot);
    if (t) this.value = t;
    return super.setup(builder);
  }

  update(frame: Any): void {
    const t = pictureOf(frame.material, this.slot);
    if (t && this.value !== t) this.value = t;
  }

  generateSnippet(builder: Any, texture: string, at: string, ...rest: Any[]): string {
    if (!this.lender) return super.generateSnippet(builder, texture, at, ...rest);
    return `textureSample( ${texture}, ${this.lender.build(builder, 'sampler')}, ${at} )`;
  }
}

/** The numbers of a surface with nothing laid over it, which no layered program is ever drawn with. */
const NO_SETS = new THREE.Vector4();
const NO_WAYS = new THREE.Vector3(0, 1, 1);

/** The object's own numbers: each picture's coordinate set, and `LayersRec.ways`. */
let numbers: { sets: Any; ways: Any } | null = null;
export function layerNumbers(): NonNullable<typeof numbers> {
  return (numbers ??= {
    sets: uniform(new THREE.Vector4()).onObjectUpdate((frame: Any) => surfaces.layersOf(frame.material)?.sets ?? NO_SETS),
    ways: uniform(new THREE.Vector3(0, 1, 1)).onObjectUpdate((frame: Any) => surfaces.layersOf(frame.material)?.ways ?? NO_WAYS),
  });
}

/** The look switch of the layers, read once a render. */
let layersOn: Any = null;
export function layersSwitch(): Any {
  return (layersOn ??= uniform(1).setGroup(renderGroup).onRenderUpdate(() => (GPU_LOOKS.layers ? 1 : 0)));
}

/** A place on the surface by the number of its coordinate set, of those the geometry carries, picked at the corner. */
function placeAt(geometry: Any, set: Any): Any {
  let at: Any = uv(0);
  for (const i of [1, 2, 3]) if (geometry.hasAttribute(`uv${i}`)) at = select(set.greaterThan(i - 0.5), uv(i), at);
  return varying(at);
}

/** What has been read for a point of a layered surface, and how much of `over` shows there. */
export interface LaidPictures {
  over?: Any;
  share?: Any;
  decal?: Any;
  dirt?: Any;
  gain?: Any;
}

/**
 * The client's own steps over a colour, in its order: `over` mixed in by its share, the decal by its own alpha, the dirt
 * multiplied in. Written in what a node and a test's numbers can both do, so the test runs these lines. The mixing is done on
 * light, as every see-through thing here is, where the client mixed the colours as shown: the two agree wherever a share is
 * nought or one, and a half share is a little brighter here.
 */
export function laidOver(colour: Any, p: LaidPictures): Any {
  if (p.over) colour = colour.add(p.over.rgb.sub(colour).mul(p.share));
  if (p.decal) colour = colour.add(p.decal.rgb.sub(colour).mul(p.decal.a));
  if (p.dirt) colour = colour.mul(p.dirt.rgb).mul(p.gain);
  return colour;
}

/**
 * The colour of a layered surface: the material's own, times the detail where it has one and its geometry the set, then what
 * is laid over it. The material's colour, white as the file comes and the editor's tint on a row that has one, is on the first
 * picture already and is put on the two laid over it here, so a tint is on the whole wall. Which pictures there are and which
 * are read alike are the same for every material whose key is this one's.
 */
export function layersColorNode(rec: LayersRec, geometry: Any, detail: THREE.Texture | null, base: Any = materialColor): Any {
  const { sets, ways } = layerNumbers();
  const set: Record<LayerSlot, Any> = { over: sets.x, mask: sets.y, decal: sets.z, dirt: sets.w };
  const lenders = new Map<string, LayerTextureNode>();
  const read: Partial<Record<LayerSlot | 'detail', Any>> = {};
  for (const { slot, texture } of layerPictures(rec, detail)) {
    const how = readAlike(texture);
    const lender = lenders.get(how) ?? null;
    const node = new LayerTextureNode(slot, slot === 'detail' ? uv(1) : placeAt(geometry, set[slot]), lender);
    if (!lender) lenders.set(how, node);
    read[slot] = node;
  }
  /** Three's own node of the material's colour, the one `materialColor` multiplies the first picture by. */
  const tint = (materialColor as Any).getColor('color');
  const tinted = (picture: Any): Any => picture && vec4(picture.rgb.mul(tint), picture.a);
  return Fn(() => {
    const own = vec4(base).toVar();
    const bare = (read.detail ? select(detailSwitch().greaterThan(0.5), own.rgb.mul(read.detail.rgb), own.rgb) : own.rgb).toVar();
    const share = read.mask?.a.mul(ways.y).add(ways.x);
    const laid = laidOver(bare, { over: tinted(read.over), share, decal: tinted(read.decal), dirt: read.dirt, gain: ways.z });
    return vec4(select(layersSwitch().greaterThan(0.5), laid, bare), own.a);
  })();
}

/** Counts for the console: copies given a detail, copies over a geometry with no second set (given nothing), and copies given layers. */
export const DETAIL_GPU_STATS = { detailed: 0, noSecondSet: 0, layered: 0 };

/**
 * The look part (`looks.ts`): its colour node is decided per build, where the geometry is known; a geometry with no second
 * set keeps three's own colour under a detail map alone.
 */
export const detailPart: LookPart = {
  name: 'detail',
  applies(m: Any): boolean {
    // The wraps went on only where the registry named a texture (`detailWrap`, `layersWrap`), so the chain alone says so.
    return (LOOKS_AT_LOAD.detail && chainHas(m.onBeforeCompile, DETAIL_HOOK)) || (LOOKS_AT_LOAD.layers && chainHas(m.onBeforeCompile, LAYERS_HOOK));
  },
  apply(node: Any, material: Any): void {
    const own = node.setupDiffuseColor;
    const base = node.colorNode ?? null;
    const detailed = LOOKS_AT_LOAD.detail && chainHas(material.onBeforeCompile, DETAIL_HOOK);
    const layered = LOOKS_AT_LOAD.layers && chainHas(material.onBeforeCompile, LAYERS_HOOK);
    node.setupDiffuseColor = function (this: Any, builder: Any) {
      const g = builder.geometry;
      const secondSet = g?.hasAttribute?.('uv1') === true;
      const rec = layered ? surfaces.layersOf(builder.material) : null;
      if (rec) {
        this.colorNode = layersColorNode(rec, g, detailed && secondSet ? detailTextureOf(builder.material) : null, base ?? materialColor);
        DETAIL_GPU_STATS.layered++;
      } else if (detailed && secondSet) {
        this.colorNode = detailColorNode(base ?? materialColor);
        DETAIL_GPU_STATS.detailed++;
      } else {
        this.colorNode = base;
        if (detailed) DETAIL_GPU_STATS.noSecondSet++;
      }
      return own.call(this, builder);
    };
  },
};
