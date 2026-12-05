// The owner's bought model of the second Death Star drawn where a ground sky holds SWG's half-built station (the Death Star
// wave). WebGPU only: the runtime makes it (`GpuRuntime.modelBodies`), nothing here is loaded on the WebGL path.
//
// **Where**: a held body (`heldBodies.ts`, hung by the sky as a card at its own yaw, pitch, size and roll) whose picture names
// the half-built stage (`modelBodyMath.ts`' `MODEL_PICTURES`) is drawn by the model instead of SWG's picture: the card's place,
// frame and size are read off the bodies' record (`BodyCardState`, which `SkyBodies.frame` writes), the model's middle raised
// along the card's up to where SWG's picture paints its station's (`MODEL_RISE`, `stand`), the card stands down while
// the model draws (`lookDrawn`, the look bodies' way), and SWG's picture comes back where the model failed to load or the
// `on` dial says so.
//
// **Drawn into a picture of its own, laid on a card where the station hangs** (the look bodies' way, `lookBody.ts`): the model
// stands in a scene of its own, its radius 1 at the distance that gives it its angular size, seen by a camera at the scene's
// origin turned as the card is (its right, up and back), and is drawn into its own multisampled half-float picture with a depth
// buffer of its own, so its triangles are depth-sorted among themselves and nothing of the world's is: the inside first
// (opaque, its cut tested), then the far half of the shell (its inner face) and the near half, both blended by the share of
// each texel that is built, never tested. The picture holds its light per unit of the star's (premultiplied by what it covers),
// and the card (`skyCard`) lays it on the sky as the moons' cards are laid: times the star's light at the top of the air over
// pi and what gets through the air along each pixel's ray, held as a whole to `BODY_TUNE.seenMost`, the sky's own light put
// back where it covers, and times the held body's `light` and the storms' fade. Drawn in the sky's group with no depth, so the
// clouds, the land and everything else pass in front of it.
//
// **Lit**: by the star from where it really is (`AIR.frame.sunDir`), the hull by its own maps (its colour, its normal map on a
// frame worked from the screen's derivatives, its roughness under a GGX highlight); the inside, and the shell's inner face
// seen through the cut, take the star only where the line from them toward it leaves the shell through its cut (the shell's
// cover by direction, the importer's `shell-cover.png`), which is as far as one draw goes toward the shell's shadow. Its own
// lamps (`glow`) and the forest moon's light from below (`fill`) are dials. (The Death Star in Endor's eclipses, the brief
// `A:\swg3js\port\DEATHSTAR-ECLIPSE.md`) Under an applied system a held body with a distance (`distanceKm`, the held card's)
// stands where it really is, and the star's light on it is the share every eclipse leaves it there (`skyShade.ts`' `heldLight`:
// the giant, the other moons and the world itself, by D's own rule, reddened through a caster's air), the light from below falls
// with the world's own daylight, and the lamps keep theirs; with no distance or no applied system its light is today's.
//
// **The lattice at a distance**: an alpha-tested lattice thins out in its mipmaps (a thin strut averaged with the holes round
// it falls under the test). Here the cut is blended by the opacity's own mipmapped mean, which is exactly the share of each
// pixel's footprint that is built, so at any distance the lattice covers what it should; only where the map is magnified is
// the edge sharpened by its screen derivative (`sharpen`). The inside is tested, its test eased by its mip level.
//
// **Built behind the loading screen**: the model loaded, its programs compiled against its own picture (`compileAsync` with
// that target set), drawn once, and its card hung in the sky's group before the sky is built. **A frame allocates nothing**:
// kept records and fields; the picture is drawn again only when the star moves in the model's frame, a dial moves, the light
// from below or the star's colour changes, or the eclipses' share moves a step (`MODEL_LIGHT_STEP`).
import * as THREE from 'three';
import { MeshBasicNodeMaterial, RenderTarget } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { surfaces } from '../../world/surfaces.ts';
import { AIR } from '../air/airApi.ts';
import { eyeExposureNode } from '../exposure/eyeBuffer.ts';
import { markMotion } from '../../core/gpu/motion.ts';
import { markSkyBehind } from '../air/airHazeMath.ts';
import { BODY_TUNE } from './bodyTier.ts';
import { LOOK_BODY_TUNE } from './lookBodyMath.ts';
import type { SkyBodyCard } from './bodyCard.ts';
import type { BodyCardState } from './skyBody.ts';
import { MODEL_BODY_STATE, MODEL_BODY_TUNE, MODEL_FILL, lightMoved, modelBodyDialsFor, modelForPicture, modelPicturePx, modelRiseTan, startTurnOf, stationCover, tuneModelBodies } from './modelBodyMath.ts';
// (the Death Star in Endor's eclipses) the applied system's motion, whose shade works the station's share of the star's light
import { MOTION_TUNE, SKY_MOTION } from '../system/skyMotion.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Discard, asin, atan, clamp, cross, dFdx, dFdy, dot, float, fwidth, inverseSqrt, length, log2, max, min, mix, negateOnBackSide, normalGeometry, normalize, positionLocal, pow, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4 } = TSL as Any;

const LUMA = [0.2126, 0.7152, 0.0722] as const;

/** A picture drawn on WebGPU read on a card: its first row is the top of what its camera saw (`lookBody.ts`' `pictureAt`). */
const pictureAt = (at: Any): Any => vec2(at.x, float(1).sub(at.y));

// ---------------------------------------------------------------- the model as loaded

/** One surface's maps: colour (sRGB, its alpha the built share), normal (glTF's), surface (green roughness, blue metal), lamps. */
export interface SurfaceMaps {
  color: THREE.Texture;
  normal: THREE.Texture;
  surface: THREE.Texture;
  glow: THREE.Texture;
}

/** The model as the drawing takes it: both meshes at radius 1, their maps, the shell's cover by direction and the importer's numbers. */
export interface ModelParts {
  outside: THREE.BufferGeometry;
  inside: THREE.BufferGeometry;
  maps: { outside: SurfaceMaps; inside: SurfaceMaps };
  /** Each surface's metal factor (the outside's map is nought everywhere and its picture is roughness alone). */
  metal: { outside: number; inside: number };
  cover: THREE.Texture;
  /** The dish's and the unbuilt side's middles (unit directions in the model's axes). */
  dish: readonly number[];
  unbuilt: readonly number[];
  dispose(): void;
}

/** Loads a model's parts from its folder's address (ending in `/`). */
export type ModelLoader = (folder: string) => Promise<ModelParts>;

/**
 * The shipped model read through three's glTF loader (its maps beside it by name, decoded straight by the game's own picture
 * plugin as every loader of the game's is: `surfaces.withPlugin`) and its cover picture.
 */
export const loadModelParts: ModelLoader = async (folder) => {
  const gltf = await surfaces.withPlugin(new GLTFLoader()).loadAsync(`${folder}death-star-2.glb`);
  const x = (gltf.scene.userData ?? {}) as { cover?: string; dish?: number[]; unbuilt?: number[] };
  const mesh = (name: string): THREE.Mesh => {
    let found: THREE.Mesh | null = null;
    gltf.scene.traverse((o) => {
      if (!found && (o as THREE.Mesh).isMesh && (o.name === name || o.parent?.name === name)) found = o as THREE.Mesh;
    });
    if (!found) throw new Error(`the model has no ${name} mesh`);
    return found;
  };
  const outside = mesh('outside');
  const inside = mesh('inside');
  const mapsOf = (m: THREE.Mesh): { maps: SurfaceMaps; metal: number } => {
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.map || !mat.normalMap || !mat.roughnessMap || !mat.emissiveMap) throw new Error(`the model's ${m.name} lacks a map`);
    for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.emissiveMap]) t.anisotropy = 8;
    return { maps: { color: mat.map, normal: mat.normalMap, surface: mat.roughnessMap, glow: mat.emissiveMap }, metal: mat.metalness };
  };
  const o = mapsOf(outside);
  const i = mapsOf(inside);
  const cover = await new THREE.TextureLoader().loadAsync(`${folder}${x.cover ?? 'shell-cover.png'}`);
  // its first row is the north pole (`v` 0), and its longitude wraps
  cover.flipY = false;
  cover.colorSpace = THREE.NoColorSpace;
  cover.wrapS = THREE.RepeatWrapping;
  cover.wrapT = THREE.ClampToEdgeWrapping;
  cover.generateMipmaps = false;
  cover.minFilter = cover.magFilter = THREE.LinearFilter;
  cover.needsUpdate = true;
  const mats = [outside.material as THREE.Material, inside.material as THREE.Material];
  return {
    outside: outside.geometry,
    inside: inside.geometry,
    maps: { outside: o.maps, inside: i.maps },
    metal: { outside: o.metal, inside: i.metal },
    cover,
    dish: Array.isArray(x.dish) ? x.dish : [1, 0, 0],
    unbuilt: Array.isArray(x.unbuilt) ? x.unbuilt : [0, 0, -1],
    dispose() {
      outside.geometry.dispose();
      inside.geometry.dispose();
      for (const t of [o.maps, i.maps]) for (const tex of Object.values(t)) tex.dispose();
      cover.dispose();
      for (const m of mats) m.dispose();
    },
  };
};

// ---------------------------------------------------------------- the model's own materials

/** What a body's materials read: kept vectors written in place by the frame (a vector uniform's field is written in place). */
interface ModelUniforms {
  /** The star's direction in the model's axes; w unused. */
  sunL: THREE.Vector4;
  /** The eye's place in the model's axes; w unused. */
  eyeL: THREE.Vector4;
  /** The way down to the ground in the model's axes; w the light from below (a share of the star's). */
  downL: THREE.Vector4;
  /** The lamps' factor (the glow dial over the star's colour, so the card's star light leaves them their own colour). */
  glow: THREE.Vector4;
  /** The outside map's and the inside map's sizes, the sharpen switch. */
  sizes: THREE.Vector4;
  /**
   * (The Death Star in Endor's eclipses) The share of the star's light reaching it, r, g, b (`skyShade.ts`' `heldLight`: every
   * eclipse from where it really stands, reddened through a caster's air); 1, 1, 1 with no distance or no applied system. w unused.
   */
  shade: THREE.Vector4;
}

/**
 * One of the model's three materials: `front` the shell's near half, `back` its far half's inner face (seen through the cut),
 * `inside` the structure within. Its output is its light per unit of the star's, premultiplied by its cover.
 */
function modelMaterial(kind: 'front' | 'back' | 'inside', maps: SurfaceMaps, metal: number, cover: THREE.Texture, U: ModelUniforms): THREE.Material {
  const m = new MeshBasicNodeMaterial() as Any;
  m.name = `gpu: death star (${kind})`;
  m.fog = false;
  m.side = kind === 'front' ? THREE.FrontSide : kind === 'back' ? THREE.BackSide : THREE.DoubleSide;
  m.depthTest = true;
  if (kind === 'inside') {
    m.transparent = false;
    m.depthWrite = true;
  } else {
    // blended over what is drawn before it by its built share (premultiplied over); the far half before the near (`renderOrder`)
    m.transparent = true;
    m.depthWrite = false;
    m.blending = THREE.CustomBlending;
    m.blendEquation = THREE.AddEquation;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.OneFactor;
    m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  }
  // the alpha is the graph's own (three multiplies a node material's alpha by its opacity)
  m.opacityNode = float(1);
  m.userData.unlit = true;
  const sunL = uniform(U.sunL);
  const eyeL = uniform(U.eyeL);
  const downL = uniform(U.downL);
  const glowU = uniform(U.glow);
  const sizes = uniform(U.sizes);
  const shadeU = uniform(U.shade);
  const shaded = kind !== 'front';
  const PI = Math.PI;
  m.colorNode = Fn(() => {
    const at = uv().toVar('dsUv');
    // every picture read at the top, before anything that branches
    const base = texture(maps.color, at).toVar('dsBase');
    const nt = texture(maps.normal, at).xyz.mul(2).sub(1).toVar('dsNt');
    const surf = texture(maps.surface, at).toVar('dsSurf');
    const lamp = texture(maps.glow, at).rgb.toVar('dsLamp');
    const p = positionLocal.toVar('dsP');
    const ng = normalize(negateOnBackSide(normalGeometry)).toVar('dsNg');
    // the normal map on a frame worked from the screen's derivatives (no tangents in the file): glTF's coordinates run down the
    // picture and its normal maps' green up it, so the green goes against the frame's second axis (three's loader's own rule)
    const dp1 = dFdx(p);
    const dp2 = dFdy(p);
    const duv1 = dFdx(at);
    const duv2 = dFdy(at);
    const dp2perp = cross(dp2, ng);
    const dp1perp = cross(ng, dp1);
    const T = dp2perp.mul(duv1.x).add(dp1perp.mul(duv2.x));
    const B = dp2perp.mul(duv1.y).add(dp1perp.mul(duv2.y));
    const inv = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-24));
    const n = normalize(T.mul(inv.mul(nt.x)).sub(B.mul(inv.mul(nt.y))).add(ng.mul(nt.z))).toVar('dsN');
    // the map's level where it is read (for the cut's edge): the larger footprint of a pixel in texels
    const mapPx = kind === 'inside' ? sizes.y : sizes.x;
    const lod = log2(max(max(length(duv1.mul(mapPx)), length(duv2.mul(mapPx))), 1e-6)).toVar('dsLod');
    const L = sunL.xyz;
    const v = normalize(eyeL.xyz.sub(p)).toVar('dsV');
    // the bump never lights a face turned from the star
    const nl = max(dot(n, L), 0).mul(smoothstep(-0.02, 0.05, dot(ng, L))).toVar('dsNl');
    const nv = max(dot(n, v), 1e-4);
    const h = normalize(L.add(v));
    const nh = max(dot(n, h), 0);
    const vh = max(dot(v, h), 0);
    const rough = clamp(surf.g, 0.15, 1);
    const a = rough.mul(rough);
    const a2 = a.mul(a);
    const met = surf.b.mul(metal);
    const albedo = base.rgb;
    const f0 = mix(vec3(0.04), albedo, met);
    const fres = f0.add(vec3(1).sub(f0).mul(pow(float(1).sub(vh), 5)));
    const dd = nh.mul(nh).mul(a2.sub(1)).add(1);
    const D = a2.div(dd.mul(dd).mul(PI));
    const vis = float(0.5).div(max(nl.mul(sqrt(nv.mul(nv).mul(float(1).sub(a2)).add(a2))).add(nv.mul(sqrt(nl.mul(nl).mul(float(1).sub(a2)).add(a2)))), 1e-5));
    // pi times the surface's reflectance a unit of the star's light (the card multiplies by the star's light over pi)
    const diffuse = albedo.mul(float(1).sub(met));
    const spec = fres.mul(D.mul(vis).mul(PI));
    // the inside and the shell's inner face take the star where the line toward it leaves the shell through its cut
    const through = (dir: Any): Any => {
      const pl = dot(p, dir);
      const pp = dot(p, p);
      const t = pl.negate().add(sqrt(max(pl.mul(pl).sub(pp.sub(1)), 0)));
      const q = normalize(p.add(dir.mul(t)));
      const lon = atan(q.x, q.z);
      const lat = asin(clamp(q.y, -1, 1));
      const cuv = vec2(lon.mul(1 / (2 * PI)).add(0.5), float(0.5).sub(lat.mul(1 / PI)));
      return float(1).sub(texture(cover, cuv).level(0).r);
    };
    const sunThrough = shaded ? through(L) : float(1);
    const downThrough = shaded ? through(downL.xyz) : float(1);
    // (the Death Star in Endor's eclipses) the star's light through every eclipse from where it stands, reddened through a
    // caster's air; the lamps and the light from below are their own
    const lit = diffuse.add(spec).mul(nl).mul(sunThrough).mul(shadeU.xyz);
    const below = diffuse.mul(downL.w).mul(max(dot(n, downL.xyz).mul(0.5).add(0.5), 0)).mul(downThrough);
    const rgb = lit.add(below).add(lamp.mul(glowU.xyz)).toVar('dsRgb');
    if (kind === 'inside') {
      // the inside's cut tested, eased by its level so its struts do not thin away in the mipmaps
      const kept = base.a.mul(float(1).add(max(lod, 0).mul(0.25)));
      If(kept.lessThan(0.5), () => {
        Discard();
      });
      return vec4(rgb, 1);
    }
    // the shell's cut by its built share (the mipmaps' mean far off); where the map is magnified, sharpened to its edge
    const a0 = clamp(base.a, 0, 1);
    const sharp = clamp(a0.sub(0.5).div(max(fwidth(a0), 1e-4)).add(0.5), 0, 1);
    const cov = mix(a0, mix(sharp, a0, clamp(lod, 0, 1)), sizes.z).toVar('dsCov');
    return vec4(rgb.mul(cov), cov);
  })();
  return m;
}

// ---------------------------------------------------------------- the card

/** The card's graph: the picture through the world's air, held to `seenMost`, the sky put back where it covers (`lookBody.ts`'). */
function skyCard(b: ModelBody, picture: THREE.Texture): THREE.Material {
  const m = new MeshBasicNodeMaterial() as Any;
  m.name = 'gpu: sky body (model)';
  m.fog = false;
  m.transparent = true;
  m.depthWrite = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.opacityNode = float(1);
  m.userData.unlit = true;
  const tables = AIR.tables;
  const c = uniform(b.cardV);
  const dirW = uniform(b.dirV);
  const rightW = uniform(b.rightV);
  const upW = uniform(b.upV);
  const eye = eyeExposureNode();
  const PI = Math.PI;
  m.colorNode = Fn(() => {
    const at = uv();
    // the card's ray in the world (directions alone): its tangent plane's coordinates over the card's half width's tangent
    const tx = at.x.sub(0.5).mul(c.x.mul(2));
    const ty = at.y.sub(0.5).mul(c.x.mul(2));
    const dW = normalize(rightW.mul(tx).add(upW.mul(ty)).add(dirW)).toVar('dsCardDW');
    const Tw = (tables ? vec3(tables.transmittanceToSpace(dW)) : vec3(1)).toVar('dsCardTw');
    const skyBack = (tables ? vec3(tables.skyRadiance(dW)) : vec3(0)).toVar('dsCardSkyBack');
    // the star's full light on a body at the top of the air (`bodyTop`), the moons' and the looks' own
    const sunTop = tables ? (tables.nodes.bodyTop ?? tables.nodes.sunTop) : vec3(1);
    const imp = texture(picture, pictureAt(at)).toVar('dsCardImp');
    // the light a white surface facing the star would send through the air, times the eye: one factor for the whole station
    const whiteLum = dot(Tw.mul(sunTop), vec3(LUMA[0], LUMA[1], LUMA[2])).mul(1 / PI).mul(eye);
    const hold = min(float(1), c.w.div(max(whiteLum, 1e-30)));
    const own = max(imp.rgb, vec3(0)).mul(Tw).mul(sunTop).mul(1 / PI).mul(hold).mul(c.z);
    const alpha = clamp(imp.a, 0, 1).mul(c.y).toVar('dsCardAlpha');
    return vec4(own.mul(c.y).add(skyBack.mul(alpha)), alpha);
  })();
  // drawn at infinity, so into the colour behind the clouds, never the see-through layer
  return markMotion(markSkyBehind(m), 'sky');
}

// ---------------------------------------------------------------- one station

/** One held body drawn by the model. */
class ModelBody {
  readonly card: SkyBodyCard;
  readonly st: BodyCardState;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(10, 1, 0.1, 100);
  readonly root = new THREE.Group();
  readonly target: Any;
  readonly size: number;
  readonly U: ModelUniforms = {
    sunL: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
    eyeL: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
    downL: new THREE.Vector4(0.5, -0.5, 0.5, 0.5),
    glow: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
    sizes: new THREE.Vector4(1024.5, 1024.5, 1.5, 0.5),
    shade: new THREE.Vector4(1, 1, 1, 0.5),
  };
  /** The card's numbers: its half width's tangent, its presence (the storms' fade), its light, the hold's most. */
  readonly cardV = new THREE.Vector4(0.1, 1, 1, 1);
  readonly dirV = new THREE.Vector3(0, 0, -1);
  readonly rightV = new THREE.Vector3(1, 0, 0);
  readonly upV = new THREE.Vector3(0, 1, 0);
  /** Its card mesh (attached once its graph exists) and the card's distance in its group. */
  mesh!: THREE.Mesh;
  mat!: THREE.Material;
  readonly cardR: number;
  /** Its angular radius (radians), its distance in its own radii, the picture's half tangent, its start turn (radians). */
  readonly alpha: number;
  readonly D: number;
  readonly tanC: number;
  readonly startTurn: number;
  /** The tangent of the angle its middle stands above its held card's (`MODEL_RISE`), along the card's up. */
  readonly rise: number;
  /** The model's turn in the card's frame, columns (written by `pose`). */
  private readonly M = new Float64Array(9);
  /** What the picture was last drawn with (the star in the model's axes, the light below, the lamps, the eclipses' share). */
  private readonly last = new Float64Array(9);
  /**
   * (The Death Star in Endor's eclipses) Its distance from the world's middle, km (the held card's, from the viewer's Save to
   * game or the start; `deathStar({ distanceKm })` moves it until the next loading screen): 0 leaves its light as before.
   */
  distanceKm = 0.5;
  private lastVersion = -1;
  up = false;
  due = true;
  drawn = 0;
  readonly materials: THREE.Material[] = [];
  constructor(card: SkyBodyCard, st: BodyCardState, parts: ModelParts, target: Any, size: number) {
    this.card = card;
    this.st = st;
    this.target = target;
    this.size = size;
    const disc = card.disc;
    const p = disc.position;
    const R = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
    this.cardR = R > 1e-6 ? R : 1;
    // the station's angular radius: its share of SWG's square (`MODEL_FILL`) of the card's half width over its distance
    const tanHalf = disc.scale.x / 2 / this.cardR;
    this.alpha = Math.atan(MODEL_FILL * tanHalf);
    this.rise = modelRiseTan(tanHalf);
    this.D = 1 / Math.sin(this.alpha);
    // the picture's frustum a little past the station's limb (its rim stands to 1.005 of its radius)
    this.tanC = Math.tan(this.alpha) * 1.03;
    this.startTurn = startTurnOf(parts.dish);
    const dk = card.held?.distanceKm;
    this.distanceKm = typeof dk === 'number' && dk > 0 ? dk : 0;
    this.cam.fov = (2 * Math.atan(this.tanC) * 180) / Math.PI;
    this.cam.near = Math.max(0.01, this.D - 1.06);
    this.cam.far = this.D + 1.06;
    this.cam.updateProjectionMatrix();
    this.cam.matrixAutoUpdate = false;
    this.cam.matrixWorldAutoUpdate = false;
    this.cardV.x = this.tanC;
    this.U.sizes.x = (parts.maps.outside.color.image as { width?: number } | undefined)?.width ?? 1024;
    this.U.sizes.y = (parts.maps.inside.color.image as { width?: number } | undefined)?.width ?? 1024;
    // the model: the inside first (opaque), then the shell's far half, then its near half
    const inside = new THREE.Mesh(parts.inside, modelMaterial('inside', parts.maps.inside, parts.metal.inside, parts.cover, this.U));
    const back = new THREE.Mesh(parts.outside, modelMaterial('back', parts.maps.outside, parts.metal.outside, parts.cover, this.U));
    const front = new THREE.Mesh(parts.outside, modelMaterial('front', parts.maps.outside, parts.metal.outside, parts.cover, this.U));
    inside.name = 'death star: inside';
    back.name = 'death star: shell, far half';
    front.name = 'death star: shell, near half';
    back.renderOrder = 1;
    front.renderOrder = 2;
    for (const o of [inside, back, front]) {
      o.frustumCulled = false;
      this.materials.push(o.material as THREE.Material);
      this.root.add(o);
    }
    this.root.matrixAutoUpdate = false;
    this.scene.add(this.root);
    this.scene.matrixWorldAutoUpdate = true;
  }

  /** Its card made with its graph (over this body's own vectors, so the frame writes them in place). */
  attach(mat: THREE.Material): void {
    this.mat = mat;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.mesh.name = 'sky body (Death Star model)';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = this.card.disc.renderOrder;
    this.mesh.visible = false;
    this.mesh.userData.unlit = true;
    this.mesh.matrixAutoUpdate = false;
  }

  /**
   * Its frame from its held card's (`dir`, `right`, `up`: unit and square to each other), turned about the card's right by the
   * rise so its middle stands where SWG's picture paints its station's (`MODEL_RISE`): its way `dir + rise up` and its up
   * `up - rise dir`, both over `sqrt(1 + rise^2)`, its right the card's. Each number read before any is written, so the card's
   * own fields may be handed in; written into `dirV`, `rightV` and `upV`, which `pose` and the card's graph read.
   */
  stand(dir: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): void {
    const k = this.rise;
    const n = 1 / Math.sqrt(1 + k * k);
    const dx = dir.x;
    const dy = dir.y;
    const dz = dir.z;
    const ux = up.x;
    const uy = up.y;
    const uz = up.z;
    this.rightV.x = right.x;
    this.rightV.y = right.y;
    this.rightV.z = right.z;
    this.dirV.x = (dx + k * ux) * n;
    this.dirV.y = (dy + k * uy) * n;
    this.dirV.z = (dz + k * uz) * n;
    this.upV.x = (ux - k * dx) * n;
    this.upV.y = (uy - k * dy) * n;
    this.upV.z = (uz - k * dz) * n;
  }

  /**
   * Everything that follows from the card's frame (`dirV`, `rightV`, `upV`) and the dials, every number into a field: the
   * model's turn (the card's frame times its tilt about the card's right and its turn about its own pole), the model stood at
   * its distance, its camera turned as the card is, the card placed (its matrix written), and the star, the eye and the way
   * down in the model's axes.
   */
  pose(): void {
    const d = this.dirV;
    const r = this.rightV;
    const u = this.upV;
    // the card's frame: columns right, up, back
    const bx = -d.x;
    const by = -d.y;
    const bz = -d.z;
    const th = this.startTurn + (MODEL_BODY_TUNE.turnDeg * Math.PI) / 180;
    const ps = (MODEL_BODY_TUNE.tiltDeg * Math.PI) / 180;
    const ct = Math.cos(th);
    const st = Math.sin(th);
    const cp = Math.cos(ps);
    const sp = Math.sin(ps);
    // R = Rx(ps) Ry(th), its columns in the card's frame
    const r00 = ct;
    const r10 = sp * st;
    const r20 = -cp * st;
    const r01 = 0;
    const r11 = cp;
    const r21 = sp;
    const r02 = st;
    const r12 = -sp * ct;
    const r22 = cp * ct;
    // M = F R: each column of R carried into the world by the card's frame
    const M = this.M;
    M[0] = r.x * r00 + u.x * r10 + bx * r20;
    M[1] = r.y * r00 + u.y * r10 + by * r20;
    M[2] = r.z * r00 + u.z * r10 + bz * r20;
    M[3] = r.x * r01 + u.x * r11 + bx * r21;
    M[4] = r.y * r01 + u.y * r11 + by * r21;
    M[5] = r.z * r01 + u.z * r11 + bz * r21;
    M[6] = r.x * r02 + u.x * r12 + bx * r22;
    M[7] = r.y * r02 + u.y * r12 + by * r22;
    M[8] = r.z * r02 + u.z * r12 + bz * r22;
    const D = this.D;
    const e = this.root.matrix.elements;
    e[0] = M[0];
    e[1] = M[1];
    e[2] = M[2];
    e[3] = 0;
    e[4] = M[3];
    e[5] = M[4];
    e[6] = M[5];
    e[7] = 0;
    e[8] = M[6];
    e[9] = M[7];
    e[10] = M[8];
    e[11] = 0;
    e[12] = d.x * D;
    e[13] = d.y * D;
    e[14] = d.z * D;
    e[15] = 1;
    this.root.matrixWorldNeedsUpdate = true;
    // its camera at the scene's origin turned as the card is
    const w = this.cam.matrixWorld.elements;
    w[0] = r.x;
    w[1] = r.y;
    w[2] = r.z;
    w[3] = 0;
    w[4] = u.x;
    w[5] = u.y;
    w[6] = u.z;
    w[7] = 0;
    w[8] = bx;
    w[9] = by;
    w[10] = bz;
    w[11] = 0;
    w[12] = 0;
    w[13] = 0;
    w[14] = 0;
    w[15] = 1;
    const vi = this.cam.matrixWorldInverse.elements;
    vi[0] = r.x;
    vi[1] = u.x;
    vi[2] = bx;
    vi[3] = 0;
    vi[4] = r.y;
    vi[5] = u.y;
    vi[6] = by;
    vi[7] = 0;
    vi[8] = r.z;
    vi[9] = u.z;
    vi[10] = bz;
    vi[11] = 0;
    vi[12] = 0;
    vi[13] = 0;
    vi[14] = 0;
    vi[15] = 1;
    // the card: right and up times its width, back, at its distance along its way
    const R = this.cardR;
    const cw = 2 * this.tanC * R;
    const k = this.mesh.matrix.elements;
    k[0] = r.x * cw;
    k[1] = r.y * cw;
    k[2] = r.z * cw;
    k[3] = 0;
    k[4] = u.x * cw;
    k[5] = u.y * cw;
    k[6] = u.z * cw;
    k[7] = 0;
    k[8] = bx;
    k[9] = by;
    k[10] = bz;
    k[11] = 0;
    k[12] = d.x * R;
    k[13] = d.y * R;
    k[14] = d.z * R;
    k[15] = 1;
    this.mesh.matrixWorldNeedsUpdate = true;
    // the star, the eye and the way down in the model's axes (M's transpose: each column dotted)
    const U = this.U;
    const s = AIR.frame.sunDir;
    U.sunL.x = s.x * M[0] + s.y * M[1] + s.z * M[2];
    U.sunL.y = s.x * M[3] + s.y * M[4] + s.z * M[5];
    U.sunL.z = s.x * M[6] + s.y * M[7] + s.z * M[8];
    U.eyeL.x = -D * (d.x * M[0] + d.y * M[1] + d.z * M[2]);
    U.eyeL.y = -D * (d.x * M[3] + d.y * M[4] + d.z * M[5]);
    U.eyeL.z = -D * (d.x * M[6] + d.y * M[7] + d.z * M[8]);
    U.downL.x = -M[1];
    U.downL.y = -M[4];
    U.downL.z = -M[7];
    // the forest moon's daylight from below while the sun is up over its ground (eased over the sun's height round the horizon)
    const lift = s.y / 0.25 + 0.5;
    const raised = lift < 0 ? 0 : lift > 1 ? 1 : lift;
    // (the Death Star in Endor's eclipses) where its world's system is applied and it has a distance: the star's light through
    // every eclipse from where it really stands (`heldLight`, its registers written first, so no number crosses the call), and
    // the ground's light from below falls with the world's own daylight (the motion's `daylight`, the air's share the eclipses
    // leave the land: night-dark under the giant); else the whole of the star's light and today's light from below, to the bit
    const mo = SKY_MOTION.now;
    const sh = mo !== null ? mo.shade : null;
    const held = this.card.held;
    if (mo !== null && sh !== null && held !== undefined && this.distanceKm > 0) {
      const io = sh.held;
      io[0] = held.dir.x;
      io[1] = held.dir.y;
      io[2] = held.dir.z;
      io[3] = this.distanceKm;
      sh.heldLight(MOTION_TUNE);
      U.shade.x = io[10];
      U.shade.y = io[11];
      U.shade.z = io[12];
      U.downL.w = MODEL_BODY_TUNE.fill * raised * mo.daylight;
    } else {
      U.shade.x = 1;
      U.shade.y = 1;
      U.shade.z = 1;
      U.downL.w = MODEL_BODY_TUNE.fill * raised;
    }
    // the lamps over the star's colour, so the card's star light leaves them their own colour at the star's brightness
    const top = AIR.frame.bodyTop;
    const lum = LUMA[0] * top.r + LUMA[1] * top.g + LUMA[2] * top.b;
    // (each branch written into the field itself: a dial's field merged with a worked number in one expression is a number made)
    const gl = MODEL_BODY_TUNE.glow * lum;
    if (top.r > 1e-6) U.glow.x = gl / top.r;
    else U.glow.x = MODEL_BODY_TUNE.glow;
    if (top.g > 1e-6) U.glow.y = gl / top.g;
    else U.glow.y = MODEL_BODY_TUNE.glow;
    if (top.b > 1e-6) U.glow.z = gl / top.b;
    else U.glow.z = MODEL_BODY_TUNE.glow;
    U.sizes.z = MODEL_BODY_TUNE.sharpen;
    // drawn again when the star moves in the model's axes, a dial moves, the light below or the lamps' colour change, or (the
    // Death Star in Endor's eclipses) the eclipses' share moves a step (`lightMoved`, `MODEL_LIGHT_STEP`)
    const L = this.last;
    const dx = U.sunL.x - L[0];
    const dy = U.sunL.y - L[1];
    const dz = U.sunL.z - L[2];
    const sm = LOOK_BODY_TUNE.stillMoves;
    const moved = dx * dx + dy * dy + dz * dz > sm * sm;
    const fillMoved = Math.abs(U.downL.w - L[3]) > 0.002;
    const glowMoved = Math.abs(U.glow.x - L[4]) > L[4] * 0.01 + 1e-6 || Math.abs(U.glow.z - L[5]) > L[5] * 0.01 + 1e-6;
    const shadeMoved = lightMoved(L, 6, U.shade);
    if (moved || fillMoved || glowMoved || shadeMoved || MODEL_BODY_STATE.version !== this.lastVersion) this.due = true;
  }

  /** What `pose` compares against next, taken as it is drawn. */
  took(): void {
    const L = this.last;
    const U = this.U;
    L[0] = U.sunL.x;
    L[1] = U.sunL.y;
    L[2] = U.sunL.z;
    L[3] = U.downL.w;
    L[4] = U.glow.x;
    L[5] = U.glow.z;
    L[6] = U.shade.x;
    L[7] = U.shade.y;
    L[8] = U.shade.z;
    this.lastVersion = MODEL_BODY_STATE.version;
    this.due = false;
  }
}

// ---------------------------------------------------------------- one sky's stations

/** The prover's switch (`__debug.deathStar({ show })`): the model drawn, or neither its card nor its picture (a cost's A/B). */
export const MODEL_BODY_SHOW = { on: true };

/** What the loading screen hands `ModelBodies.make`. */
export interface ModelBodyScreen {
  /** The screen's height in pixels and the camera's vertical field (degrees): the picture's size. */
  screenH: number;
  fovDeg: number;
  /** The game's base address (`import.meta.env.BASE_URL`). */
  base: string;
  /** The loader (the shipped model's by default; the node tests hand their own). */
  load?: ModelLoader;
}

/** A sky's held bodies drawn by the model: one set a sky, made behind its loading screen. */
export class ModelBodies {
  private readonly bodies: ModelBody[] = [];
  private readonly renderer: Any;
  private readonly clear = new THREE.Color();
  private parts: ModelParts | null = null;
  /** Why the model is not drawn, where it is not (it failed to load), else ''. */
  why = '';
  /** What the screen took, for the console. */
  private readonly made: Record<string, unknown>[] = [];

  private constructor(renderer: Any) {
    this.renderer = renderer;
  }

  /**
   * A sky's held bodies that name the half-built station made ready behind its loading screen: the model loaded once, each
   * body's scene, picture and card made, its programs compiled against its picture and drawn once, its card hung beside the
   * held card in the sky's group (before the sky is built) and the held card stood down. A model that does not load leaves
   * SWG's pictures as they are, and says so once.
   */
  static async make(renderer: Any, cards: readonly SkyBodyCard[], screen: ModelBodyScreen): Promise<ModelBodies> {
    const s = new ModelBodies(renderer);
    CURRENT.add(s);
    const want = cards.filter((c) => c.held && modelForPicture(c.held.picture) && c.disc.userData.swgBodyCard && c.disc.parent);
    if (!want.length) return s;
    const t0 = performance.now();
    const folder = `${screen.base}models/${modelForPicture(want[0].held!.picture)}/`;
    try {
      s.parts = await (screen.load ?? loadModelParts)(folder);
    } catch (err) {
      s.why = `the model at ${folder} did not load (${(err as Error).message}): SWG's picture stays`;
      console.warn(`sky: ${s.why}`);
      return s;
    }
    const loadMs = performance.now() - t0;
    for (const card of want) {
      const st = card.disc.userData.swgBodyCard as BodyCardState;
      const disc = card.disc;
      const R = disc.position.length();
      const tanHalf = disc.scale.x / 2 / (R > 1e-6 ? R : 1);
      const px = modelPicturePx(tanHalf, screen.fovDeg, screen.screenH, MODEL_BODY_TUNE.pictureMost);
      const target = new RenderTarget(px, px, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, samples: LOOK_BODY_TUNE.samples, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      target.texture.name = `death star ${card.held!.name}`;
      const b = new ModelBody(card, st, s.parts, target, px);
      b.attach(skyCard(b, target.texture));
      disc.parent!.add(b.mesh);
      s.bodies.push(b);
      // stood where it hangs (the card's own frame as hung), its programs compiled against its own picture, drawn once
      s.placeFirst(b);
      const tc = performance.now();
      await s.compile(b);
      s.draw1(b);
      b.took();
      st.lookDrawn = MODEL_BODY_TUNE.on >= 0.5;
      s.made.push({ held: card.held!.name, picture: card.held!.picture, px, radiusDeg: Number(((b.alpha * 180) / Math.PI).toFixed(3)), startTurnDeg: Number(((b.startTurn * 180) / Math.PI).toFixed(2)), loadMs: Math.round(loadMs), compileMs: Math.round(performance.now() - tc) });
    }
    return s;
  }

  /** A body stood as its card hangs (the card's turn as hung: `held.quaternion`'s columns), before the bodies' frame places it. */
  private placeFirst(b: ModelBody): void {
    const h = b.card.held!;
    b.rightV.set(1, 0, 0).applyQuaternion(h.quaternion);
    b.upV.set(0, 1, 0).applyQuaternion(h.quaternion);
    b.stand(h.dir, b.rightV, b.upV);
    b.cardV.z = h.light;
    b.pose();
  }

  /** The model's programs compiled against its own picture (its format, its samples, its depth), behind the screen. */
  private async compile(b: ModelBody): Promise<void> {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(b.target);
    let p: Promise<unknown>;
    try {
      p = r.compileAsync(b.scene, b.cam) as Promise<unknown>;
    } finally {
      r.setRenderTarget(prev);
    }
    await p;
  }

  /**
   * Once a game frame, after the bodies' frame has placed the held cards (`SkyBodies.frame`): each station's card frame read off
   * its held card's record, its card placed and shown with it, the held card stood down while the model draws (or shown, the
   * `on` dial at 0), and whether its picture is due. Allocates nothing.
   */
  frame(): void {
    const on = MODEL_BODY_TUNE.on >= 0.5;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      const st = b.st;
      st.lookDrawn = on;
      b.up = on && st.shown && MODEL_BODY_SHOW.on;
      b.mesh.visible = b.up;
      if (!b.up) continue;
      b.mesh.renderOrder = b.card.disc.renderOrder;
      b.stand(st.dir, st.right, st.up);
      b.cardV.y = st.card.w;
      const held = b.card.held;
      if (held) b.cardV.z = held.light;
      else b.cardV.z = 1;
      b.cardV.w = BODY_TUNE.seenMost;
      b.pose();
    }
  }

  /** Before the scene's passes (the world's `airFrame`): each shown station drawn into its picture where it is due. */
  draw(): void {
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (!b.up || !b.due) continue;
      this.draw1(b);
      b.took();
    }
  }

  /** One station drawn into its picture. */
  private draw1(b: ModelBody): void {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const alpha = r.getClearAlpha();
    r.getClearColor(this.clear);
    r.setRenderTarget(b.target);
    r.setClearColor(0x000000, 0);
    try {
      r.clear(true, true, false);
      r.render(b.scene, b.cam);
    } finally {
      r.setClearColor(this.clear, alpha);
      r.setRenderTarget(prev);
    }
    b.drawn++;
  }

  get count(): number {
    return this.bodies.length;
  }

  /** (The Death Star in Endor's eclipses) Every station stood `km` from the world's middle (the console's), its picture due. */
  standAt(km: number): void {
    for (const b of this.bodies) {
      b.distanceKm = km;
      b.due = true;
    }
  }

  report(): Record<string, unknown> {
    const fov = SCREEN_SEEN.fovDeg;
    return {
      why: this.why || undefined,
      bodies: this.bodies.map((b) => {
        const size = (b.card.disc.scale.x / 2 / b.cardR) * 3;
        return {
          held: b.card.held?.name,
          picture: b.card.held?.picture,
          shown: b.up,
          drawn: b.drawn,
          px: b.size,
          radiusDeg: Number(((b.alpha * 180) / Math.PI).toFixed(3)),
          turnDeg: Number((((b.startTurn * 180) / Math.PI) + MODEL_BODY_TUNE.turnDeg).toFixed(2)),
          sunInModel: [b.U.sunL.x, b.U.sunL.y, b.U.sunL.z].map((v) => Number(v.toFixed(3))),
          // (the Death Star in Endor's eclipses) its distance, the share of the star's light reaching it and the light from below
          eclipse: {
            distanceKm: b.distanceKm,
            share: [b.U.shade.x, b.U.shade.y, b.U.shade.z].map((v) => Number(v.toPrecision(4))),
            fromBelow: Number(b.U.downL.w.toPrecision(4)),
            ...(b.distanceKm > 0 && SKY_MOTION.now?.shade ? { where: SKY_MOTION.now.shade.heldReport(SKY_MOTION.now) } : { where: b.distanceKm > 0 ? 'no applied system here: the whole of the star\'s light, as before' : 'no distance: the whole of the star\'s light, as before' }),
          },
          // what it covers on this screen and the next ones at SWG's size and the viewer's largest (`stationCover`)
          cover: {
            here: stationCover(size, fov, SCREEN_SEEN.w, SCREEN_SEEN.h, b.U.sizes.x),
            atViewerMost: stationCover(20, fov, SCREEN_SEEN.w, SCREEN_SEEN.h, b.U.sizes.x),
          },
        };
      }),
      made: this.made,
      tune: { ...MODEL_BODY_TUNE },
    };
  }

  /** The console's bench: the first station drawn into its picture `n` times back to back, the main thread's milliseconds a draw. */
  bench(n: number): number | null {
    const b = this.bodies[0];
    if (!b) return null;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) this.draw1(b);
    return (performance.now() - t0) / n;
  }

  /** A station's picture read back (RGBA half floats as numbers), or null. */
  async picture(i: number): Promise<{ width: number; height: number; data: Float32Array } | null> {
    const b = this.bodies[i];
    if (!b) return null;
    const raw = (await this.renderer.readRenderTargetPixelsAsync(b.target, 0, 0, b.size, b.size)) as Uint16Array;
    const out = new Float32Array(raw.length);
    for (let k = 0; k < raw.length; k++) out[k] = THREE.DataUtils.fromHalfFloat(raw[k]);
    return { width: b.size, height: b.size, data: out };
  }

  /** Everything let go: the cards out of their group, the pictures, the materials, the model; the held cards shown again. */
  dispose(forget: (materials: Iterable<THREE.Material>) => void): void {
    const mats: THREE.Material[] = [];
    for (const b of this.bodies) {
      b.mesh.removeFromParent();
      b.mesh.geometry.dispose();
      mats.push(b.mat, ...b.materials);
      b.target.dispose();
      b.st.lookDrawn = false;
    }
    forget(mats);
    for (const m of mats) m.dispose();
    this.parts?.dispose();
    this.parts = null;
    this.bodies.length = 0;
    CURRENT.delete(this);
  }
}

/** The sets standing, for the console. */
const CURRENT = new Set<ModelBodies>();

/** The screen the report reads its coverage by (the world writes it at each set's making). */
export const SCREEN_SEEN = { w: 1920, h: 1080, fovDeg: 60 };

/** Linear half-float pixels as an sRGB PNG's address, `gain` times, over black where clear (rows as read: the top first). */
function pngOf(data: Float32Array, w: number, h: number, gain: number): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const img = g.createImageData(w, h);
  const enc = (v: number): number => {
    const x = v <= 0 ? 0 : v >= 1 ? 1 : v;
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));
  };
  for (let i = 0; i < w * h * 4; i += 4) {
    img.data[i] = enc(data[i] * gain);
    img.data[i + 1] = enc(data[i + 1] * gain);
    img.data[i + 2] = enc(data[i + 2] * gain);
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * `__debug.deathStar()` says each station the model draws (its picture's size, its radius, its turn, the star in its axes, what
 * it covers on the screen at SWG's size and at the viewer's largest) and the dials; `({ tune: { on, turnDeg, tiltDeg, glow,
 * fill, sharpen } })` moves them; `({ show: false })` takes the model out for a cost's A/B; `({ picture: i, gain })` answers a
 * station's own picture as a PNG's address (its light per unit of the star's, times `gain`); (the Death Star in Endor's
 * eclipses) `({ distanceKm })` stands every station that far from the world's middle until the next loading screen (0 its light
 * as before; the Save to game's number is the viewer's "Distance (km)"), held to the file's range.
 */
async function modelBodiesHook(o?: { tune?: Record<string, unknown>; show?: boolean; picture?: number; gain?: number; bench?: number; distanceKm?: number }): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  if (o && typeof o.distanceKm === 'number' && Number.isFinite(o.distanceKm)) {
    const v = o.distanceKm < 0 ? 0 : o.distanceKm > 100000 ? 100000 : o.distanceKm;
    if (v !== o.distanceKm) out.said = [`distanceKm: held to ${v} (0 to 100000)`];
    for (const s of CURRENT) s.standAt(v);
  }
  if (o && typeof o.bench === 'number' && o.bench > 0) {
    const set = [...CURRENT][0];
    const ms = set ? set.bench(Math.min(1000, Math.floor(o.bench))) : null;
    out.bench = ms === null ? 'no station' : { draws: Math.floor(o.bench), mainMsADraw: Number(ms.toFixed(4)) };
  }
  if (o?.tune) {
    const said = tuneModelBodies(o.tune);
    if (said.length) out.said = said;
  }
  if (o && typeof o.show === 'boolean') {
    MODEL_BODY_SHOW.on = o.show;
    MODEL_BODY_STATE.version++;
  }
  if (o && typeof o.picture === 'number') {
    const set = [...CURRENT][0];
    const p = set ? await set.picture(o.picture) : null;
    out.picture = p ? { width: p.width, png: pngOf(p.data, p.width, p.height, o.gain ?? 1) } : 'no such station';
  }
  return { ...out, sets: [...CURRENT].map((s) => s.report()), line: `__debug.deathStar({ tune: ${JSON.stringify(MODEL_BODY_TUNE)} })` };
}

/** The console's hook as main reads it (`__debug.deathStar`), and the dials the debug menu asks for. */
export const modelBodiesConsole = modelBodiesHook;
export { modelBodyDialsFor };
