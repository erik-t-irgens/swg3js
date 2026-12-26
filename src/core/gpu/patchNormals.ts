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
// And of the formats of two channels three takes one alone for two (`getTextureType`): plain bytes or half floats as a pair, a
// packed map's blocks as four. The answer is the same and the program's text is not, so the key above would give a person either
// text by whom it met first, and a crowd of packed people, whose recoloured normals and the flat one are plain, both. Each is read
// as a pair here. This one stands on three's class: three keeps the one node that reads every material's normal map to itself.
//
// A material whose normal map has three channels keeps the key it always had, so with nothing packed nothing here changes. Its
// switch (`localStorage['swg.gpu.patch.normals'] = '0'` at load, `__debug.gpu({ patches: { normals: false } })` for what is
// built from then on) is there to show the fault.
import { TextureNode } from 'three/webgpu';
import { twoChannels } from '../../world/packedPictures.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export const NORMALS_PATCH = { on: true, applied: false, why: '' as string };

let typed = false;

export function installNormalsPatch(renderer: Any): void {
  const N = renderer._nodes;
  const keyOf = N.getCustomProgramCacheKey.bind(N);
  N.getCustomProgramCacheKey = (material: Any, scene: Any): string => {
    const key = keyOf(material, scene);
    return NORMALS_PATCH.on && material.normalMap && twoChannels(material.normalMap) ? `${key}normal of two channels,` : key;
  };
  if (!typed) {
    typed = true;
    const proto = TextureNode.prototype as Any;
    const typeOf = proto.generateNodeType;
    proto.generateNodeType = function (this: Any, builder: Any): string {
      return NORMALS_PATCH.on && this.gatherNode === null && this.value && twoChannels(this.value) ? 'vec2' : typeOf.call(this, builder);
    };
  }
  NORMALS_PATCH.applied = true;
}
