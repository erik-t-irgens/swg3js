// A model of ours as something to draw: the model loaded, its three materials and its three meshes, with nothing about where it
// hangs. Two drawings stand on it, so the station is one station wherever it is seen: a held card of Endor's ground
// (`modelBody.ts`), and a look (`src/sky/look/build.js`' `buildLook` for a look of kind 'model': the viewer's close look at it,
// a place of its zone or its ground, and the game's space zones by `lookBody.ts`). WebGPU only.
//
// **Drawn** in three meshes on one unit sphere: the inside first (opaque, its cut tested), then the far half of the shell (its
// inner face), then the near half, both blended by the share of each texel that is built, never tested.
//
// **Lit** by the star, the hull by its own maps (its colour, its normal map on a frame worked from the screen's derivatives, its
// roughness under a GGX highlight); the inside, and the shell's inner face seen through the cut, take the star only where the
// line from them toward it leaves the shell through its cut (the shell's cover by direction, the importer's `shell-cover.png`),
// which is as far as one draw goes toward the shell's shadow. Then a light from below and its own lamps.
//
// **The lattice at a distance**: an alpha-tested lattice thins out in its mipmaps (a thin strut averaged with the holes round
// it falls under the test). Here the cut is blended by the opacity's own mipmapped mean, which is exactly the share of each
// pixel's footprint that is built, so at any distance the lattice covers what it should; only where the map is magnified is
// the edge sharpened by its screen derivative (`sharpen`). The inside is tested, its test eased by its mip level.
import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { surfaces } from '../../world/surfaces.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Discard, asin, atan, clamp, cross, dFdx, dFdy, dot, float, fwidth, inverseSqrt, length, log2, max, mix, negateOnBackSide, normalGeometry, normalize, positionLocal, pow, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4 } = TSL as Any;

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

// ---------------------------------------------------------------- one model shared by every look of it

/** The loader the looks' models are read with (the shipped one; the node tests hand their own). */
export const MODEL_LOOK_LOAD: { load: ModelLoader } = { load: loadModelParts };

interface Shared {
  parts: Promise<ModelParts>;
  refs: number;
  /** Its going, asked for when the last look of it was let go (`KEEP_MS`), or null. */
  going: ReturnType<typeof setTimeout> | null;
}
const SHARED = new Map<string, Shared>();
/** How long a model nobody draws is kept, ms: a page changing its place or a jump between two zones takes it again within this. */
const KEEP_MS = 4000;

/** A model's parts by its folder's name under `public/models/`, loaded once and shared; let go with `releaseModel`. */
export async function acquireModel(model: string): Promise<ModelParts> {
  let s = SHARED.get(model);
  if (!s) {
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
    s = { parts: MODEL_LOOK_LOAD.load(`${base}models/${model}/`), refs: 0, going: null };
    SHARED.set(model, s);
  }
  s.refs++;
  // (taken again within its moment, it is kept a whole moment the next time it is let go)
  if (s.going !== null) clearTimeout(s.going);
  s.going = null;
  try {
    return await s.parts;
  } catch (err) {
    // a load that failed is asked again by the next one who wants it
    if (SHARED.get(model) === s) SHARED.delete(model);
    throw err;
  }
}

/** One look of a model let go: the model itself goes once nobody has drawn it for a moment. */
export function releaseModel(model: string): void {
  const s = SHARED.get(model);
  if (!s) return;
  s.refs--;
  if (s.refs > 0) return;
  s.going = setTimeout(() => {
    if (SHARED.get(model) === s) SHARED.delete(model);
    void s.parts.then((p) => p.dispose());
  }, KEEP_MS);
}

// ---------------------------------------------------------------- its light

/** What a held body's materials read: kept vectors written in place by the frame (a vector uniform's field is written in place). */
export interface ModelUniforms {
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
   * The share of the star's light reaching it, r, g, b (`skyShade.ts`' `heldLight`: every eclipse from where it really stands,
   * reddened through a caster's air); 1, 1, 1 with no distance or no applied system. w unused.
   */
  shade: THREE.Vector4;
}

/** What the materials' graph reads, as nodes: directions and the eye in the model's own axes, the rest as `ModelUniforms` says. */
export interface ModelLight {
  sun: Any;
  eye: Any;
  down: Any;
  below: Any;
  glow: Any;
  sizes: Any;
  shade: Any;
  /** The last step: the light per unit of the star's (`rgb`, the lamps apart in `lamps`) and the cover, to the material's output. */
  finish?: (rgb: Any, lamps: Any, cover: Any) => Any;
}

/** A held body's light: its kept vectors as uniforms, the output its light per unit of the star's, premultiplied by its cover. */
export function uniformLight(U: ModelUniforms): ModelLight {
  const downL = uniform(U.downL);
  return { sun: uniform(U.sunL).xyz, eye: uniform(U.eyeL).xyz, down: downL.xyz, below: downL.w, glow: uniform(U.glow).xyz, sizes: uniform(U.sizes), shade: uniform(U.shade).xyz };
}

// ---------------------------------------------------------------- its materials and meshes

/**
 * One of the model's three materials: `front` the shell's near half, `back` its far half's inner face (seen through the cut),
 * `inside` the structure within.
 */
function modelMaterial(kind: 'front' | 'back' | 'inside', maps: SurfaceMaps, metal: number, cover: THREE.Texture, light: () => ModelLight): THREE.Material {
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
  const Lt = light();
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
    const mapPx = kind === 'inside' ? Lt.sizes.y : Lt.sizes.x;
    const lod = log2(max(max(length(duv1.mul(mapPx)), length(duv2.mul(mapPx))), 1e-6)).toVar('dsLod');
    const L = Lt.sun;
    const v = normalize(Lt.eye.sub(p)).toVar('dsV');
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
    const downThrough = shaded ? through(Lt.down) : float(1);
    // the star's light through every eclipse from where it stands, reddened through a caster's air; the lamps and the light
    // from below are their own
    const lit = diffuse.add(spec).mul(nl).mul(sunThrough).mul(Lt.shade);
    const below = diffuse.mul(Lt.below).mul(max(dot(n, Lt.down).mul(0.5).add(0.5), 0)).mul(downThrough);
    const lamps = lamp.mul(Lt.glow);
    const out = Lt.finish;
    const rgb = (out ? lit.add(below) : lit.add(below).add(lamps)).toVar('dsRgb');
    if (kind === 'inside') {
      // the inside's cut tested, eased by its level so its struts do not thin away in the mipmaps
      const kept = base.a.mul(float(1).add(max(lod, 0).mul(0.25)));
      If(kept.lessThan(0.5), () => {
        Discard();
      });
      return out ? out(rgb, lamps, float(1)) : vec4(rgb, 1);
    }
    // the shell's cut by its built share (the mipmaps' mean far off); where the map is magnified, sharpened to its edge
    const a0 = clamp(base.a, 0, 1);
    const sharp = clamp(a0.sub(0.5).div(max(fwidth(a0), 1e-4)).add(0.5), 0, 1);
    const cov = mix(a0, mix(sharp, a0, clamp(lod, 0, 1)), Lt.sizes.z).toVar('dsCov');
    return out ? out(rgb, lamps, cov) : vec4(rgb.mul(cov), cov);
  })();
  return m;
}

/**
 * The model's three meshes in the order they are drawn: the inside, the shell's far half, its near half (`renderOrder` 0, 1, 2).
 * `light` is asked once a material. Their materials are the caller's to let go; the geometry and the maps are the parts'.
 */
export function modelMeshes(parts: ModelParts, light: () => ModelLight): THREE.Mesh[] {
  const inside = new THREE.Mesh(parts.inside, modelMaterial('inside', parts.maps.inside, parts.metal.inside, parts.cover, light));
  const back = new THREE.Mesh(parts.outside, modelMaterial('back', parts.maps.outside, parts.metal.outside, parts.cover, light));
  const front = new THREE.Mesh(parts.outside, modelMaterial('front', parts.maps.outside, parts.metal.outside, parts.cover, light));
  inside.name = 'death star: inside';
  back.name = 'death star: shell, far half';
  front.name = 'death star: shell, near half';
  back.renderOrder = 1;
  front.renderOrder = 2;
  for (const o of [inside, back, front]) o.frustumCulled = false;
  return [inside, back, front];
}

/**
 * The shell's near half in depth alone, where it is mostly built, for a model standing among other bodies in one scene (the
 * viewer's place view; the game draws each body in a picture of its own and needs none): the shell is blended and writes no
 * depth, so a far body's rim or clouds, drawn later in the list, would be laid over it. Drawn right after the near half.
 */
export function modelDepthMesh(parts: ModelParts): THREE.Mesh {
  const m = new MeshBasicNodeMaterial() as Any;
  m.name = 'gpu: death star (depth)';
  m.fog = false;
  m.transparent = true;
  m.colorWrite = false;
  m.depthWrite = true;
  m.colorNode = Fn(() => {
    If(texture(parts.maps.outside.color, uv()).a.lessThan(0.5), () => {
      Discard();
    });
    return vec4(0, 0, 0, 0);
  })();
  const o = new THREE.Mesh(parts.outside, m);
  o.name = 'death star: shell, its depth';
  o.renderOrder = 2;
  o.frustumCulled = false;
  return o;
}

/** The outside map's and the inside map's widths, texels (what the cut's edge is measured by). */
export function modelMapSizes(parts: ModelParts): [number, number] {
  const w = (t: THREE.Texture): number => (t.image as { width?: number } | undefined)?.width ?? 1024;
  return [w(parts.maps.outside.color), w(parts.maps.inside.color)];
}
