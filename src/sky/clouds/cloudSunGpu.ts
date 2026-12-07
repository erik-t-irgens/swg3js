// Row 24a's item 8, the card's half of the clouds' shadow (`cloudSun.ts` is the pure half: the dials, the frame, the twin, the
// check's numbers): the map's picture, the readers' two fixed texture bindings and the one function every lit program and compute
// reads (`cloudSunNode`, `cloudSunAtViewNode`), the give-way the ground and the rings read at each point (`cloudSunGiveAtViewNode`),
// and the two sources' depths as nodes. Reached only through the march (`cloudMarch.ts`), the sun's light
// (`src/core/gpu/cloudSunLight.ts`), the ground (`gpuGround.ts`) and the haze (`airTables.ts`), all on the WebGPU side.

import * as THREE from 'three/webgpu';
import { Storage3DTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { BAKE_GRIDS, BAKE_N, BAKE_R } from './cloudBake.ts';
import { BAKE_PICTURES, BAKE_U } from './cloudBakeGpu.ts';
import { SUN_BAKE_SEAM, SUN_BAKE_WINDOW, SUN_LIGHT_LEAST, SUN_MAP, SUN_MAP_MADE, SUN_MAP_WINDOW, SUN_TWIN_BAKE, SUN_U } from './cloudSun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, abs, cameraViewMatrix, clamp, exp, float, floor, max, min, mix, renderGroup, select, texture3D, uniform, vec3, vec4 } = TSL as Any;

// The twin reads the bake's frame the card reads.
SUN_TWIN_BAKE.u = BAKE_U;

/** The map's picture (made once a session, with the readers' nodes, before any lit program is built: 2 MB of half floats). */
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

/**
 * The shared nodes (made at the first graph that asks, once a session). Both sources' pictures are bound in every reader for good,
 * each a 3D texture's node (`texture3D`: the plain node builds its place as two numbers whatever it is handed) over a picture made
 * once a session and never made again, resized or let go (the bake's depths, `BAKE_PICTURES`, and the map, `SUN_PICTURES`), and the
 * source is picked by the uniform alone: a render object keeps the bind groups it was last refreshed with, and three refreshes a still
 * or bundled object's bindings only in full, so a picture swapped under one binding reached only the objects three happened to
 * refresh after the swap (a third of the lit world drew a one-texel nought, the bundled meshes never took the bake: `webgpu.md`).
 */
let nodes: { texA: Any; texB: Any; cs0: Any; cs1: Any; cs2: Any; cs3: Any; cs4: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any; fn: Any } | null = null;
function sunNodes(): NonNullable<typeof nodes> {
  if (nodes) return nodes;
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const texA = texture3D(BAKE_PICTURES.depths);
  const texB = texture3D(SUN_PICTURES.map);
  const n = { texA, texB, cs0: g(SUN_U.cs0), cs1: g(SUN_U.cs1), cs2: g(SUN_U.cs2), cs3: g(SUN_U.cs3), cs4: g(SUN_U.cs4), bk0: g(BAKE_U.bk0), bk1: g(BAKE_U.bk1), bk2: g(BAKE_U.bk2), bk3: g(BAKE_U.bk3), fn: null as Any };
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
      depth.assign(sunDepthNodes(n.texA, n.texB, n, p, y, src));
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

/** A lit fragment's place from its view-space place (three's `positionView`): its offset in the world's axes and its world height. */
function atView(n: { cs0: Any }, pv: Any): { p: Any; y: Any } {
  const p = vec4(pv, 0).mul(cameraViewMatrix).xyz;
  return { p, y: p.y.add(n.cs0.y) };
}

/**
 * At a lit fragment, from its view-space place (three's `positionView`, worked out of matrices made in doubles): turned into the
 * world's axes by the view's turn, its height the camera's plus its own. The drawing camera is taken to be the scene's own (the
 * uniforms are moved onto it by the sun's frame, `cloudSunHold`, before anything is drawn); another camera's fragments are shaded
 * where that camera's offset puts them.
 */
export function cloudSunAtViewNode(pv: Any): Any {
  const n = sunNodes();
  const a = atView(n, pv);
  return n.fn(a.p, a.y);
}

/**
 * The ground's and the rings' say at a fragment (from its view-space place): how far the client's tile gives way there, 0 to 1. Where
 * ours is drawn this frame it is the share of ours at the point (the map's fade past its reach eased into the bake's where the bake's
 * grids are whole, the bake's own past its far grid), so past ours' reach the client's tile comes back and the far ground keeps a
 * cloud shadow; with ours chosen and none drawn (no source whole yet, a light too low) the tile gives way everywhere, so it never
 * flickers in; with the client's chosen, nowhere. Window sums only, no picture read.
 */
export function cloudSunGiveAtViewNode(pv: Any): Any {
  const n = sunNodes();
  const a = atView(n, pv);
  const give = float(n.cs3.w).toVar('swgSunGive');
  const src = n.cs0.w;
  // (Its own names: the program also holds the light's call, `cloudSunAtViewNode`, and three renames a name met twice with a warning.)
  If(give.greaterThan(0.5).and(src.greaterThan(0.5)).and(n.cs1.y.greaterThan(SUN_LIGHT_LEAST)), () => {
    const eA = float(sunBakeFadeNodes(n, a.p, a.y, 'G').fade).toVar('swgSunGA');
    If(src.lessThan(1.5), () => {
      give.assign(eA);
    }).Else(() => {
      give.assign(max(sunMapFadeNodes(n, a.p, a.y, 'G').fade, eA.mul(n.cs0.x)));
    });
  });
  return give;
}

/** A grid's picture coordinates across for a point's lattice offset (`nx`, `nz`, cells from the centre) and the centre's stored cell `b.zw`, `n` cells a side. */
function across(nx: Any, nz: Any, bz: Any, bw: Any, cells: number): { x: Any; y: Any } {
  return { x: nx.add(bz).add(0.5).mul(1 / cells), y: nz.add(bw).add(0.5).mul(1 / cells) };
}

/**
 * The depth toward the light at a point `p` (relative) of world height `y` from the source `src` (a node: 1 the bake, 2 the map), its
 * pictures `texA` (the bake's depths) and `texB` (the map): the bake's (A) alone; or the map's (B) faded out over its last cells and,
 * past it, the bake's where its grids are whole (`cs0.x`), so the map's 16 km is not the shadow's reach. The lit fragments' and the
 * haze's (`cloudSunNode`, with the uniform) and the check's columns (with a number) alike.
 */
export function sunDepthNodes(texA: Any, texB: Any, n: { cs0: Any; cs1: Any; cs2: Any; cs3: Any; cs4: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any }, p: Any, y: Any, src: Any, t = ''): Any {
  const out = float(0).toVar(`swgSun${t}D`);
  const wA = float(1).toVar(`swgSun${t}WA`);
  If(float(src).greaterThan(1.5), () => {
    const b = sunMapDepthNodes(texB, n, p, y, t);
    out.assign(b.depth.mul(b.fade));
    wA.assign(float(1).sub(b.fade).mul(n.cs0.x));
  });
  If(wA.greaterThan(0), () => {
    out.addAssign(sunBakeDepthNodes(texA, n, p, y, t).mul(wA));
  });
  return out;
}

/**
 * A's window at a point `p` (relative) of world height `y`: the point's place followed up the light to the grids' floor, its far
 * grid's lattice offset (`fx`, `fz`), the larger of its two distances from the centre (`fMax`, cells) and the far grid's fade over its
 * last `SUN_BAKE_SEAM` cells (1 inside, nought past it).
 */
function sunBakeFadeNodes(n: { cs1: Any; bk1: Any; bk2: Any }, p: Any, y: Any, t: string): { qx: Any; qz: Any; yq: Any; fx: Any; fz: Any; fMax: Any; fade: Any } {
  const L = n.cs1.xyz;
  const ly = max(L.y, SUN_LIGHT_LEAST);
  const fl = n.bk2.x;
  const up = max(fl.sub(y), 0).div(ly).toVar(`swgSun${t}AUp`);
  const qx = p.x.add(L.x.mul(up)).toVar(`swgSun${t}AQx`);
  const qz = p.z.add(L.z.mul(up)).toVar(`swgSun${t}AQz`);
  const yq = max(y, fl).toVar(`swgSun${t}AY`);
  const fx = qx.sub(n.bk1.x).div(n.bk2.z).toVar(`swgSun${t}AFx`);
  const fz = qz.sub(n.bk1.y).div(n.bk2.z).toVar(`swgSun${t}AFz`);
  const fMax = max(abs(fx.add(0.5)), abs(fz.add(0.5))).toVar(`swgSun${t}AFm`);
  return { qx, qz, yq, fx, fz, fMax, fade: clamp(float(SUN_BAKE_WINDOW).sub(fMax).mul(1 / SUN_BAKE_SEAM), 0, 1) };
}

/**
 * A: the bake's depth toward the light at a point `p` (relative) of world height `y`: under the floor the light followed up to it;
 * the near grid's R inside it, eased into the far grid's over its last `SUN_BAKE_SEAM` cells, plus the far grid's G; nought past the
 * far grid, faded out over its last cells. Reads `tex` as the bake's depths picture (`BAKE_R`'s channels).
 */
export function sunBakeDepthNodes(tex: Any, n: { cs1: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any }, p: Any, y: Any, t = ''): Any {
  const out = float(0).toVar(`swgSun${t}A`);
  const fl = n.bk2.x;
  const w = sunBakeFadeNodes(n, p, y, t);
  If(w.fMax.lessThan(SUN_BAKE_WINDOW), () => {
    const F = BAKE_GRIDS.far.slices;
    // (A slice's height is its cell's times the grids' upward stretch, `bk3.w`.)
    const wF = clamp(w.yq.sub(fl).div(n.bk2.z.mul(n.bk3.w)), 0, F - 1);
    const af = across(w.fx, w.fz, n.bk1.z, n.bk1.w, BAKE_N);
    const tf = tex.sample(vec3(af.x, af.y, wF.add(0.5).mul(1 / BAKE_R.depth))).level(0).toVar(`swgSun${t}ATf`);
    const r = float(tf.z).toVar(`swgSun${t}AR`);
    const nx = w.qx.sub(n.bk0.x).div(n.bk2.y).toVar(`swgSun${t}ANx`);
    const nz = w.qz.sub(n.bk0.y).div(n.bk2.y).toVar(`swgSun${t}ANz`);
    const nMax = max(abs(nx.add(0.5)), abs(nz.add(0.5))).toVar(`swgSun${t}ANm`);
    If(nMax.lessThan(SUN_BAKE_WINDOW), () => {
      const N = BAKE_GRIDS.near.slices;
      const wN = clamp(w.yq.sub(fl).div(n.bk2.y.mul(n.bk3.w)), 0, N - 1);
      const c = min(floor(wN.mul(1 / BAKE_R.nearStride)), BAKE_R.nearParts - 1).toVar(`swgSun${t}AC`);
      const local = wN.sub(c.mul(BAKE_R.nearStride));
      const an = across(nx, nz, n.bk0.z, n.bk0.w, BAKE_N);
      const tn = tex.sample(vec3(an.x, an.y, local.add(0.5).mul(1 / BAKE_R.depth))).level(0).toVar(`swgSun${t}ATn`);
      const nr = select(c.lessThan(0.5), tn.x, tn.y);
      r.assign(mix(r, nr, clamp(float(SUN_BAKE_WINDOW).sub(nMax).mul(1 / SUN_BAKE_SEAM), 0, 1)));
    });
    out.assign(r.add(tf.w).mul(w.fade));
  });
  return out;
}

/**
 * B's window at a point `p` (relative) of world height `y`: the map's lattice offset of where the point's line toward the light
 * crosses the stack's lowest band bottom (`cs3.y`), its distance along the line from there (`s`), the larger of its two distances from
 * the centre (`mMax`, cells) and the fade over the map's last cells (1 inside, nought past it).
 */
function sunMapFadeNodes(n: { cs1: Any; cs2: Any; cs3: Any; cs4: Any }, p: Any, y: Any, t: string): { s: Any; mx: Any; mz: Any; mMax: Any; fade: Any } {
  const L = n.cs1.xyz;
  const ly = max(L.y, SUN_LIGHT_LEAST);
  const s = y.sub(n.cs3.y).div(ly).toVar(`swgSun${t}BS`);
  const mx = p.x.sub(L.x.mul(s)).sub(n.cs2.x).div(n.cs3.x).toVar(`swgSun${t}BMx`);
  const mz = p.z.sub(L.z.mul(s)).sub(n.cs2.y).div(n.cs3.x).toVar(`swgSun${t}BMz`);
  const mMax = max(abs(mx.add(0.5)), abs(mz.add(0.5))).toVar(`swgSun${t}BMm`);
  return { s, mx, mz, mMax, fade: clamp(float(SUN_MAP_WINDOW).sub(mMax).div(n.cs4.z), 0, 1) };
}

/**
 * B: the map's depth toward the light at a point `p` (relative) of world height `y`: the map's cell where the point's line toward the
 * light crosses the stack's lowest band bottom (`cs3.y`), the share of its depth from the point's own place on that line to the back
 * (all of it from below the front, none past the back); nought past the map. Answered with the map's fade over its last cells, which
 * the caller lays on (`sunDepthNodes`: the bake past it).
 */
export function sunMapDepthNodes(tex: Any, n: { cs1: Any; cs2: Any; cs3: Any; cs4: Any }, p: Any, y: Any, t = ''): { depth: Any; fade: Any } {
  const out = float(0).toVar(`swgSun${t}B`);
  const w = sunMapFadeNodes(n, p, y, t);
  const fade = float(w.fade).toVar(`swgSun${t}BE`);
  If(w.mMax.lessThan(SUN_MAP_WINDOW), () => {
    const a = across(w.mx, w.mz, n.cs2.z, n.cs2.w, SUN_MAP.n);
    const m = tex.sample(vec3(a.x, a.y, 0.5)).level(0).toVar(`swgSun${t}BT`);
    const share = clamp(m.z.sub(max(w.s, 0)).div(max(m.z.sub(m.y), 1)), 0, 1);
    out.assign(m.x.mul(share));
  });
  return { depth: out, fade };
}

/** The nodes the map's and the check's computes read (the same uniform nodes and pictures every reader takes). */
export function cloudSunUniformNodes(): { texA: Any; texB: Any; cs0: Any; cs1: Any; cs2: Any; cs3: Any; cs4: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any } {
  const n = sunNodes();
  return { texA: n.texA, texB: n.texB, cs0: n.cs0, cs1: n.cs1, cs2: n.cs2, cs3: n.cs3, cs4: n.cs4, bk0: n.bk0, bk1: n.bk1, bk2: n.bk2, bk3: n.bk3 };
}
