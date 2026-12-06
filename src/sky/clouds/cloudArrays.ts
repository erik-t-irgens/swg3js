// Row 24a, item 1 (the light bake's brief, 5 December): the march's per-frame arrays in one uniform array.
//
// The march read six uniform arrays (each layer's noise frame `off`, `off2` and `streak`, each layer's reach `rch` with the cut's
// own vectors `RECIPE_U.rq` after it, and the profile's `poff` and `ptypes`), and every uniform array is a uniform buffer of its own:
// with the face's, the march stood at WebGPU's twelve uniform buffers a stage, the most this card offers, so nothing could be added
// to it. They are now one uniform array of the very same vectors, laid out here (`MARCH_ARRAYS`): three copies each vector into the
// one buffer as it copied each into its own, and the writers are untouched (every suite that reads `CLOUD_U` and `RECIPE_U` by name
// reads what it read). A pure move: the march's views read each vector at its array's base plus the index it read before.
// (The brief's storage buffer was built first and timed dearer, 0.04 to 0.16 ms at High's standard views both ways round against a
// floor of 0.07 at most: a uniform array is read through the card's constant cache, a storage buffer is not.)
import type * as THREE from 'three';
import { CLOUD_LAYER_MAX } from './cloudLayers.ts';
import { PROFILE_TYPE_FLOATS } from './cloudProfile.ts';
import { RQ_AT } from './cloudRecipeGpu.ts';

/** Where each array stands in the one array, in vec4s (the cut's `rq` after the layers' reaches, as `RCH` held it). */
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

/** The vectors the march reads, as the march's uniforms and the cut's hold them. */
export interface MarchArraySources {
  off: readonly THREE.Vector4[];
  off2: readonly THREE.Vector4[];
  streak: readonly THREE.Vector4[];
  rch: readonly THREE.Vector4[];
  rq: readonly THREE.Vector4[];
  poff: readonly THREE.Vector4[];
  ptypes: readonly THREE.Vector4[];
}

/**
 * The one array's vectors, each source's own objects at its place (`MARCH_ARRAYS`): not copies, so whatever a writer puts in a
 * vector is what three sends. Made once, when the first march graph is built.
 */
export function marchArrayVectors(s: MarchArraySources): THREE.Vector4[] {
  return [...s.off, ...s.off2, ...s.streak, ...s.rch, ...s.rq, ...s.poff, ...s.ptypes];
}
