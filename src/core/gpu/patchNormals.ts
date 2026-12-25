// A private patch of three (`patchTable.ts`), on WebGPU alone and only where `patchApplies` says three is the revision it was
// written for: a material's program is keyed on whether its normal map holds two channels or three.
//
// Three writes a normal map of two channels (a packed one, `src/world/packedPictures.ts`) another way into the program: the
// height is worked out of the two sides (`MaterialNode`, by the map's format). But the key it finds a finished program by
// (`RenderObject.getMaterialCacheKey`) says nothing of a texture's format. So of two materials alike in all else, one wearing a
// packed normal map and one a picture the browser decoded, whichever was built first gave both its program: a packed map read
// for a blue it has not got lights a wall from behind, and an unpacked one has its own height thrown away. The WebGL renderer
// keys it (`packedNormalMap`).
//
// A material whose normal map has three channels keeps the key it always had, so with nothing packed nothing here changes. Its
// switch (`localStorage['swg.gpu.patch.normals'] = '0'` at load, `__debug.gpu({ patches: { normals: false } })` for what is
// built from then on) is there to show the fault.
import * as THREE from 'three';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export const NORMALS_PATCH = { on: true, applied: false, why: '' as string };

/** The formats three reads a normal map's two sides alone from. */
const TWO_CHANNELS = new Set<number>([THREE.RGFormat, THREE.RED_GREEN_RGTC2_Format, THREE.RG11_EAC_Format]);

export function installNormalsPatch(renderer: Any): void {
  const N = renderer._nodes;
  const keyOf = N.getCustomProgramCacheKey.bind(N);
  N.getCustomProgramCacheKey = (material: Any, scene: Any): string => {
    const key = keyOf(material, scene);
    return NORMALS_PATCH.on && material.normalMap && TWO_CHANNELS.has(material.normalMap.format) ? `${key}normal of two channels,` : key;
  };
  NORMALS_PATCH.applied = true;
}
