// Row 24a's item 8, the card's half of the clouds' shadow (`cloudSun.ts` is the pure half: the dials, the frame, the twin, the
// check's numbers): the map's picture, the readers' one texture binding and the one function every lit program and compute reads
// (`cloudSunNode`, `cloudSunAtViewNode`), the give-way the ground and the rings read, and the two sources' depths as nodes. Reached
// only through the march (`cloudMarch.ts`), the sun's light (`src/core/gpu/cloudSunLight.ts`), the ground (`gpuGround.ts`) and the
// haze (`airTables.ts`), all on the WebGPU side.

import * as THREE from 'three/webgpu';
import { NodeUpdateType, Storage3DTexture, Texture3DNode } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { BAKE_GRIDS, BAKE_N, BAKE_R } from './cloudBake.ts';
import { BAKE_U } from './cloudBakeGpu.ts';
import { SUN_BAKE_SEAM, SUN_BAKE_WINDOW, SUN_LIGHT_LEAST, SUN_MAP, SUN_MAP_MADE, SUN_MAP_WINDOW, SUN_TEX, SUN_TWIN_BAKE, SUN_U } from './cloudSun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, abs, cameraViewMatrix, clamp, exp, float, floor, max, min, mix, renderGroup, select, uniform, vec3, vec4 } = TSL as Any;

// The twin reads the bake's frame the card reads.
SUN_TWIN_BAKE.u = BAKE_U;

/** The map's picture (made once, at its first ask: 4 MB of half floats). */
export const SUN_PICTURES = (() => {
  let m: Storage3DTexture | null = null;
  return {
    get made(): boolean {
      return m !== null;
    },
    get map(): Storage3DTexture {
      if (!m) {
        m = new Storage3DTexture(SUN_MAP.n, SUN_MAP.n, 1);
        m.name = 'fx.gpu.clouds.shadow.map';
        m.type = THREE.HalfFloatType;
        m.format = THREE.RGBAFormat;
        m.minFilter = THREE.LinearFilter;
        m.magFilter = THREE.LinearFilter;
        m.wrapS = THREE.RepeatWrapping;
        m.wrapT = THREE.RepeatWrapping;
        (m as Any).wrapR = THREE.ClampToEdgeWrapping;
        m.generateMipmaps = false;
        SUN_MAP_MADE.made = true;
      }
      return m;
    },
  };
})();

/** One texel of nought (a source not there yet reads no cloud), a filtered 3D half-float picture as the sources are, made once. */
let fallback: THREE.Data3DTexture | null = null;
function sunFallback(): THREE.Data3DTexture {
  if (!fallback) {
    const t = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1);
    t.name = 'fx.gpu.clouds.shadow.none';
    t.type = THREE.HalfFloatType;
    t.format = THREE.RGBAFormat;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    (t as Any).wrapR = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    fallback = t;
  }
  return fallback;
}

/**
 * The readers' texture node: one binding, its picture taken from `SUN_TEX` once a render (as the ground's `LiveTexture`), every sample a
 * clone over this base. A source swapped is a bind group made again, never a program (both are 3D half-float pictures of four channels).
 */
class SunTexture extends (Texture3DNode as Any) {
  // (A 3D texture's node, never the plain one: the plain one builds its place as two numbers whatever it is handed, and every lit
  // program then failed to parse on the card, while every suite passed.)
  constructor(value: THREE.Texture) {
    super(value);
    this.updateType = NodeUpdateType.RENDER;
    this.isSunTexture = true;
  }

  update(): void {
    const t = SUN_TEX.value ?? sunFallback();
    if (this.value !== t) this.value = t;
  }
}

/** The shared nodes (made at the first graph that asks, once a session). */
let nodes: { tex: Any; cs0: Any; cs1: Any; cs2: Any; cs3: Any; cs4: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any; fn: Any } | null = null;
function sunNodes(): NonNullable<typeof nodes> {
  if (nodes) return nodes;
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const tex = new SunTexture(sunFallback()) as Any;
  const n = { tex, cs0: g(SUN_U.cs0), cs1: g(SUN_U.cs1), cs2: g(SUN_U.cs2), cs3: g(SUN_U.cs3), cs4: g(SUN_U.cs4), bk0: g(BAKE_U.bk0), bk1: g(BAKE_U.bk1), bk2: g(BAKE_U.bk2), bk3: g(BAKE_U.bk3), fn: null as Any };
  nodes = n;
  // Inline at each call, never a layout function: three 0.187 builds a layout function's body once for every program of the backend,
  // so the uniforms read inside it were the first program's struct members, and every other lit program failed to parse (a real
  // page's console, 205 errors at the arrival, while every suite passed). One call a program (the sun's colour, the haze's sample).
  n.fn = Fn((args: Any[]) => {
    const [p, y] = [...args];
    const depth = float(0).toVar('swgSunDepth');
    const src = n.cs0.w;
    const L = n.cs1.xyz;
    If(src.greaterThan(0.5).and(L.y.greaterThan(SUN_LIGHT_LEAST)), () => {
      If(src.lessThan(1.5), () => {
        depth.assign(sunBakeDepthNodes(n.tex, n, p, y));
      }).Else(() => {
        depth.assign(sunMapDepthNodes(n.tex, n, p, y));
      });
    });
    return exp(depth.mul(n.cs1.w).negate());
  });
  return n;
}

/**
 * The clouds' shadow at a point `p`, the clouds' frame's camera's offset to it in the world's axes (metres), of world height `y`: the
 * cloud's transmittance toward the light, 1 where none is drawn. A fragment's or a compute's alike. No place measured from the
 * world's middle reaches the card (the anchor rule): the camera's own place stays in `SUN_IN`, in doubles.
 */
export function cloudSunNode(p: Any, y: Any): Any {
  return sunNodes().fn(p, y);
}

/**
 * At a lit fragment, from its view-space place (three's `positionView`, worked out of matrices made in doubles): turned into the
 * world's axes by the view's turn, its height the camera's plus its own. The drawing camera is taken to be the clouds' frame's (the
 * scene's own camera, which the clouds draw with); another camera's fragments are shaded where that camera's offset puts them.
 */
export function cloudSunAtViewNode(pv: Any): Any {
  const n = sunNodes();
  const p = vec4(pv, 0).mul(cameraViewMatrix).xyz;
  return n.fn(p, p.y.add(n.cs0.y));
}

/** The ground's and the rings' say: 1 where ours is drawn this frame, so the client's tile gives way (read beside its own switch). */
export function cloudSunGiveNode(): Any {
  return sunNodes().cs3.w;
}

/** A grid's picture coordinates across for a point's lattice offset (`nx`, `nz`, cells from the centre) and the centre's stored cell `b.zw`, `n` cells a side. */
function across(nx: Any, nz: Any, bz: Any, bw: Any, cells: number): { x: Any; y: Any } {
  return { x: nx.add(bz).add(0.5).mul(1 / cells), y: nz.add(bw).add(0.5).mul(1 / cells) };
}

/**
 * A: the bake's depth toward the light at a point `p` (relative) of world height `y`: under the floor the light followed up to it;
 * the near grid's R inside it, eased into the far grid's over its last `SUN_BAKE_SEAM` cells, plus the far grid's G; nought past the
 * far grid, faded out over its last cells. Reads `tex` as the bake's depths picture (`BAKE_R`'s channels). A graph's nodes; the
 * check's compute hands its own texture node (`cloudMarch.ts`).
 */
export function sunBakeDepthNodes(tex: Any, n: { cs1: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any }, p: Any, y: Any): Any {
  const out = float(0).toVar('swgSunA');
  const L = n.cs1.xyz;
  const ly = max(L.y, SUN_LIGHT_LEAST);
  const fl = n.bk2.x;
  const up = max(fl.sub(y), 0).div(ly).toVar('swgSunAUp');
  const qx = p.x.add(L.x.mul(up)).toVar('swgSunAQx');
  const qz = p.z.add(L.z.mul(up)).toVar('swgSunAQz');
  const yq = max(y, fl).toVar('swgSunAY');
  const fx = qx.sub(n.bk1.x).div(n.bk2.z).toVar('swgSunAFx');
  const fz = qz.sub(n.bk1.y).div(n.bk2.z).toVar('swgSunAFz');
  const fMax = max(abs(fx.add(0.5)), abs(fz.add(0.5))).toVar('swgSunAFm');
  If(fMax.lessThan(SUN_BAKE_WINDOW), () => {
    const F = BAKE_GRIDS.far.slices;
    // (A slice's height is its cell's times the grids' upward stretch, `bk3.w`.)
    const wF = clamp(yq.sub(fl).div(n.bk2.z.mul(n.bk3.w)), 0, F - 1);
    const af = across(fx, fz, n.bk1.z, n.bk1.w, BAKE_N);
    const tf = tex.sample(vec3(af.x, af.y, wF.add(0.5).mul(1 / BAKE_R.depth))).level(0).toVar('swgSunATf');
    const r = float(tf.z).toVar('swgSunAR');
    const nx = qx.sub(n.bk0.x).div(n.bk2.y).toVar('swgSunANx');
    const nz = qz.sub(n.bk0.y).div(n.bk2.y).toVar('swgSunANz');
    const nMax = max(abs(nx.add(0.5)), abs(nz.add(0.5))).toVar('swgSunANm');
    If(nMax.lessThan(SUN_BAKE_WINDOW), () => {
      const N = BAKE_GRIDS.near.slices;
      const wN = clamp(yq.sub(fl).div(n.bk2.y.mul(n.bk3.w)), 0, N - 1);
      const c = min(floor(wN.mul(1 / BAKE_R.nearStride)), BAKE_R.nearParts - 1).toVar('swgSunAC');
      const local = wN.sub(c.mul(BAKE_R.nearStride));
      const an = across(nx, nz, n.bk0.z, n.bk0.w, BAKE_N);
      const tn = tex.sample(vec3(an.x, an.y, local.add(0.5).mul(1 / BAKE_R.depth))).level(0).toVar('swgSunATn');
      const nr = select(c.lessThan(0.5), tn.x, tn.y);
      r.assign(mix(r, nr, clamp(float(SUN_BAKE_WINDOW).sub(nMax).mul(1 / SUN_BAKE_SEAM), 0, 1)));
    });
    out.assign(r.add(tf.w).mul(clamp(float(SUN_BAKE_WINDOW).sub(fMax).mul(1 / SUN_BAKE_SEAM), 0, 1)));
  });
  return out;
}

/**
 * B: the map's depth toward the light at a point `p` (relative) of world height `y`: the map's cell where the point's line toward the
 * light crosses the stack's lowest band bottom (`cs3.y`), the share of its depth from the point's own place on that line to the back
 * (all of it from below the front, none past the back), faded out over the map's last cells; nought past it.
 */
export function sunMapDepthNodes(tex: Any, n: { cs1: Any; cs2: Any; cs3: Any; cs4: Any }, p: Any, y: Any): Any {
  const out = float(0).toVar('swgSunB');
  const L = n.cs1.xyz;
  const ly = max(L.y, SUN_LIGHT_LEAST);
  const s = y.sub(n.cs3.y).div(ly).toVar('swgSunBS');
  const mx = p.x.sub(L.x.mul(s)).sub(n.cs2.x).div(n.cs3.x).toVar('swgSunBMx');
  const mz = p.z.sub(L.z.mul(s)).sub(n.cs2.y).div(n.cs3.x).toVar('swgSunBMz');
  const mMax = max(abs(mx.add(0.5)), abs(mz.add(0.5))).toVar('swgSunBMm');
  If(mMax.lessThan(SUN_MAP_WINDOW), () => {
    const a = across(mx, mz, n.cs2.z, n.cs2.w, SUN_MAP.n);
    const t = tex.sample(vec3(a.x, a.y, 0.5)).level(0).toVar('swgSunBT');
    const share = clamp(t.z.sub(max(s, 0)).div(max(t.z.sub(t.y), 1)), 0, 1);
    out.assign(t.x.mul(share).mul(clamp(float(SUN_MAP_WINDOW).sub(mMax).div(n.cs4.z), 0, 1)));
  });
  return out;
}

/** The nodes the map's and the check's computes read (the same uniform nodes every reader takes). */
export function cloudSunUniformNodes(): { cs0: Any; cs1: Any; cs2: Any; cs3: Any; cs4: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any } {
  const n = sunNodes();
  return { cs0: n.cs0, cs1: n.cs1, cs2: n.cs2, cs3: n.cs3, cs4: n.cs4, bk0: n.bk0, bk1: n.bk1, bk2: n.bk2, bk3: n.bk3 };
}
