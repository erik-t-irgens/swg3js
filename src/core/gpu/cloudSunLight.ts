// The sun on WebGPU, lit through the clouds. The sun (`sun.ts`' one directional light with the cascades) is three's
// `DirectionalLight` with its node given by `registerNode` when this module loads (on `start.ts`'s import, before any material is
// built), as the carried lights' are (`carriedLights.ts`): the node's colour is three's own uniform times the cloud's part of the one
// sun answer at the fragment (`sunReach.ts`). Laid on the colour node itself, so everything three builds from it carries it: the
// shadowed colour the lit materials take (the colour times the answer's solid part, `sun.ts`), the unshadowed one the leaf cards' own
// sum reads (`gpuCard.ts`' `baseColorNode`), the ground's and the far rings' (three's lighting, `gpuGround.ts`). With the clouds not
// drawn, or the light bake switched off or its grids not yet whole, the part is 1 to the bit (a branch the uniform skips), so the
// light is three's own; the light count, every light's id and its cast flag (three's key) are three's too, so nothing is built in play.
//
// It is a node of its own because three asks a light for its shadow only where a thing takes shadow: what takes none (a hologram, a
// far card), and everything with Shadows switched off, stands under the clouds all the same.
//
// Nothing here is loaded on the WebGL path.
import * as THREE from 'three';
import { DirectionalLightNode } from 'three/webgpu';
import { SUN_AT_FRAGMENT, sunReach } from './sunReach.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The last sun made (the proofs' way to the scene it lights: `light.parent`). */
export const CLOUD_SUN_LIGHT: { light: THREE.DirectionalLight | null } = { light: null };

/** The sun light, lit through the clouds (`sun.ts` makes its one light of this class). */
export class CloudSunLight extends THREE.DirectionalLight {
  constructor(color?: THREE.ColorRepresentation, intensity?: number) {
    super(color, intensity);
    CLOUD_SUN_LIGHT.light = this;
  }
}

/** What the node has built, for the report: how many light nodes were made (one per lights node three keeps). */
export const CLOUD_SUN_LIGHT_STATS = { nodes: 0 };

/** Three's directional light node with its colour times what the cloud lets through at the fragment. */
class CloudSunLightNode extends (DirectionalLightNode as Any) {
  static get type(): string {
    return 'CloudSunLightNode';
  }

  constructor(light: Any = null) {
    super(light);
    // Three's colour uniform (written from the light's colour and intensity each frame), once a node, so a program holds one lookup.
    (this as Any).colorNode = (this as Any).colorNode.mul(sunReach(SUN_AT_FRAGMENT).cloud);
    CLOUD_SUN_LIGHT_STATS.nodes++;
  }
}

(CloudSunLight as Any).registerNode(CloudSunLightNode);
