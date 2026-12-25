// Row 24a's item 8, the card's half of the clouds' shadow (`cloudSun.ts` is the pure half: the dial, the frame, the twin, the check's
// numbers): the readers' one fixed texture binding and the cloud's part of the one answer to how much of the sun reaches a place
// (`cloudSunNode`, `cloudSunAtViewNode`: `src/core/gpu/sunReach.ts` asks them, for every lit program and compute), the give-way the
// ground and the rings read at each point (`cloudSunGiveAtViewNode`), and the bake's light as nodes. Reached only through the march
// (`cloudMarch.ts`), that answer and the ground (`gpuGround.ts`), all on the WebGPU side.

import * as TSL from 'three/tsl';
import { BAKE_GRIDS, BAKE_L, BAKE_N } from './cloudBake.ts';
import { BAKE_PICTURES, BAKE_U } from './cloudBakeGpu.ts';
import { SUN_BAKE_SEAM, SUN_BAKE_WINDOW, SUN_LIGHT_LEAST, SUN_TWIN_BAKE, SUN_U } from './cloudSun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, abs, cameraViewMatrix, clamp, float, floor, max, min, mix, renderGroup, select, texture3D, uniform, vec3, vec4 } = TSL as Any;

// The twin reads the bake's frame the card reads.
SUN_TWIN_BAKE.u = BAKE_U;

/**
 * The shared nodes (made at the first graph that asks, once a session). The bake's light picture is bound in every reader for good,
 * a 3D texture's node (`texture3D`: the plain node builds its place as two numbers whatever it is handed) over a picture made once a
 * session and never made again, resized or let go (`BAKE_PICTURES`), and whether it is drawn is the uniform's alone: a render object
 * keeps the bind groups it was last refreshed with, and three refreshes a still or bundled object's bindings only in full, so a
 * picture swapped under one binding reached only the objects three happened to refresh after the swap (a third of the lit world drew
 * a one-texel nought, the bundled meshes never took the bake: `webgpu.md`).
 */
let nodes: { tex: Any; cs0: Any; cs1: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any; fn: Any } | null = null;
function sunNodes(): NonNullable<typeof nodes> {
  if (nodes) return nodes;
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const tex = texture3D(BAKE_PICTURES.light);
  const n = { tex, cs0: g(SUN_U.cs0), cs1: g(SUN_U.cs1), bk0: g(BAKE_U.bk0), bk1: g(BAKE_U.bk1), bk2: g(BAKE_U.bk2), bk3: g(BAKE_U.bk3), fn: null as Any };
  nodes = n;
  // Inline at each call, never a layout function: three 0.187 builds a layout function's body once for every program of the backend,
  // so the uniforms read inside it were the first program's struct members, and every other lit program failed to parse (a real
  // page's console, 205 errors at the arrival, while every suite passed). One call a program (the sun's colour, the haze's sample).
  // (The clouds' consolidation, C2.5: `cs0.x` alone decides, since every writer of `SUN_U` sets it to 1 only with the light over
  // `SUN_LIGHT_LEAST` and the tile's give-way on, `cloudSun.test.ts`; the light's test beside it decided nothing.)
  n.fn = Fn((args: Any[]) => {
    const [p, y] = [...args];
    const through = float(1).toVar('swgSunThrough');
    If(n.cs0.x.greaterThan(0.5), () => {
      through.assign(sunBakeLightNodes(n.tex, n, p, y));
    });
    return through;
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
 * the bake's shadow is drawn this frame it is the bake's share at the point (its far grid's fade over its last cells), so past the
 * bake's reach the client's tile comes back; with the grids whole under a light too low to cast, or a clear sky, the tile gives way
 * everywhere; with the bake switched off or its grids not yet whole, nowhere. Window sums only, no picture read.
 */
export function cloudSunGiveAtViewNode(pv: Any): Any {
  const n = sunNodes();
  const a = atView(n, pv);
  const give = float(n.cs0.z).toVar('swgSunGive');
  // (Its own names: the program also holds the light's call, `cloudSunAtViewNode`, and three renames a name met twice with a warning.)
  // (C2.5: `cs0.x` alone, as in the light's function: it is 1 only with the give-way's own lane 1 and the light over the least.)
  If(n.cs0.x.greaterThan(0.5), () => {
    give.assign(sunBakeFadeNodes(n, a.p, a.y, 'G').fade);
  });
  return give;
}

/** A grid's picture coordinates across for a point's lattice offset (`nx`, `nz`, cells from the centre) and the centre's stored cell `b.zw`, `n` cells a side. */
function across(nx: Any, nz: Any, bz: Any, bw: Any, cells: number): { x: Any; y: Any } {
  return { x: nx.add(bz).add(0.5).mul(1 / cells), y: nz.add(bw).add(0.5).mul(1 / cells) };
}

/**
 * The bake's window at a point `p` (relative) of world height `y`: the point's place followed up the light to the grids' floor, its
 * far grid's lattice offset (`fx`, `fz`), the larger of its two distances from the centre (`fMax`, cells) and the far grid's fade over
 * its last `SUN_BAKE_SEAM` cells (1 inside, nought past it).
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
 * What the bake says gets through toward the light at a point `p` (relative) of world height `y`: under the floor the light followed up
 * to it; inside the near grid its own part times the far grid's past it (a line's light is its parts' multiplied), eased over the near
 * grid's last `SUN_BAKE_SEAM` cells into the far grid's for the whole line; all of it past the far grid, eased in over its last cells.
 * Every blend is of light, never of depth, the cells' own the bake's (`BAKE_SOFT`): two filtered taps. Reads `tex` as the bake's light
 * picture (`BAKE_L`'s channels). The lit fragments' and the haze's (`cloudSunNode`) and the check's column alike.
 */
export function sunBakeLightNodes(tex: Any, n: { cs1: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any }, p: Any, y: Any, t = ''): Any {
  const out = float(1).toVar(`swgSun${t}A`);
  const fl = n.bk2.x;
  const w = sunBakeFadeNodes(n, p, y, t);
  If(w.fMax.lessThan(SUN_BAKE_WINDOW), () => {
    const F = BAKE_GRIDS.far.slices;
    // (A slice's height is its cell's times the grids' upward stretch, `bk3.w`.)
    const wF = clamp(w.yq.sub(fl).div(n.bk2.z.mul(n.bk3.w)), 0, F - 1);
    const af = across(w.fx, w.fz, n.bk1.z, n.bk1.w, BAKE_N);
    const tf = tex.sample(vec3(af.x, af.y, wF.add(0.5).mul(1 / BAKE_L.depth))).level(0).toVar(`swgSun${t}ATf`);
    const l = float(tf.z).toVar(`swgSun${t}AL`);
    const nx = w.qx.sub(n.bk0.x).div(n.bk2.y).toVar(`swgSun${t}ANx`);
    const nz = w.qz.sub(n.bk0.y).div(n.bk2.y).toVar(`swgSun${t}ANz`);
    const nMax = max(abs(nx.add(0.5)), abs(nz.add(0.5))).toVar(`swgSun${t}ANm`);
    If(nMax.lessThan(SUN_BAKE_WINDOW), () => {
      const N = BAKE_GRIDS.near.slices;
      const wN = clamp(w.yq.sub(fl).div(n.bk2.y.mul(n.bk3.w)), 0, N - 1);
      const c = min(floor(wN.mul(1 / BAKE_L.nearStride)), BAKE_L.nearParts - 1).toVar(`swgSun${t}AC`);
      const local = wN.sub(c.mul(BAKE_L.nearStride));
      const an = across(nx, nz, n.bk0.z, n.bk0.w, BAKE_N);
      const tn = tex.sample(vec3(an.x, an.y, local.add(0.5).mul(1 / BAKE_L.depth))).level(0).toVar(`swgSun${t}ATn`);
      const near = select(c.lessThan(0.5), tn.x, tn.y).mul(tf.w);
      l.assign(mix(l, near, clamp(float(SUN_BAKE_WINDOW).sub(nMax).mul(1 / SUN_BAKE_SEAM), 0, 1)));
    });
    out.assign(mix(float(1), l, w.fade));
  });
  return out;
}

/** The nodes the check's compute reads (the same uniform nodes and picture every reader takes). */
export function cloudSunUniformNodes(): { tex: Any; cs0: Any; cs1: Any; bk0: Any; bk1: Any; bk2: Any; bk3: Any } {
  const n = sunNodes();
  return { tex: n.tex, cs0: n.cs0, cs1: n.cs1, bk0: n.bk0, bk1: n.bk1, bk2: n.bk2, bk3: n.bk3 };
}
