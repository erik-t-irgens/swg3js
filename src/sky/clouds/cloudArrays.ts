// Row 24a, item 1 (the light bake's brief, 5 December): the march's per-frame arrays in one read-only storage buffer.
//
// The march read six uniform arrays (each layer's noise frame `off`, `off2` and `streak`, each layer's reach `rch` with the cut's
// own vectors `RECIPE_U.rq` after it, and the profile's `poff` and `ptypes`), and every uniform array is a binding of its own: with
// the face's, the march stood at WebGPU's twelve uniform buffers a stage, the most this card offers, so nothing could be added to it.
// They are now one storage buffer read only, laid out here (`MARCH_ARRAYS`), copied from the very vectors their writers fill (the
// writers are untouched: every suite that reads `CLOUD_U` and `RECIPE_U` by name reads what it read) once a frame, just before the
// march is drawn, the moment three read the uniform arrays at. A pure move: the march's views of the buffer read each vector at its
// array's base plus the index it read before.
import * as THREE from 'three';
import { CLOUD_LAYER_MAX } from './cloudLayers.ts';
import { PROFILE_TYPE_FLOATS } from './cloudProfile.ts';
import { RQ_AT } from './cloudRecipeGpu.ts';

/** Where each array stands in the one buffer, in vec4s (the cut's `rq` after the layers' reaches, as `RCH` held it). */
export const MARCH_ARRAYS = (() => {
  const L = CLOUD_LAYER_MAX;
  const off = 0;
  const off2 = off + L;
  const streak = off2 + L;
  const rch = streak + L;
  const poff = rch + L + RQ_AT.size;
  const ptypes = poff + L;
  const size = ptypes + PROFILE_TYPE_FLOATS / 4;
  return { off, off2, streak, rch, poff, ptypes, size } as const;
})();

/** The vectors a frame copies, as the march's uniforms and the cut's hold them. */
export interface MarchArraySources {
  off: readonly THREE.Vector4[];
  off2: readonly THREE.Vector4[];
  streak: readonly THREE.Vector4[];
  rch: readonly THREE.Vector4[];
  rq: readonly THREE.Vector4[];
  poff: readonly THREE.Vector4[];
  ptypes: readonly THREE.Vector4[];
}

/** One run of vectors into `f` from vec4 `at`, lane by lane (no call that hands a number back). */
function copyRun(f: Float32Array, at: number, v: readonly THREE.Vector4[]): void {
  let o = at * 4;
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    f[o] = x.x;
    f[o + 1] = x.y;
    f[o + 2] = x.z;
    f[o + 3] = x.w;
    o += 4;
  }
}

/**
 * The frame's arrays into the buffer's mirror, each at its place (`MARCH_ARRAYS`). Allocates nothing. Every lane is written each
 * frame, the writers' own values as three read them from a uniform array (a float32 of the field's double).
 */
export function writeMarchArrays(f: Float32Array, s: MarchArraySources): void {
  const A = MARCH_ARRAYS;
  copyRun(f, A.off, s.off);
  copyRun(f, A.off2, s.off2);
  copyRun(f, A.streak, s.streak);
  copyRun(f, A.rch, s.rch);
  copyRun(f, A.rch + s.rch.length, s.rq);
  copyRun(f, A.poff, s.poff);
  copyRun(f, A.ptypes, s.ptypes);
}
