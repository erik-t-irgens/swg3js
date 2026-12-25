// The suns on WebGPU, as they reach what they light.
//
// **The sun** (`sun.ts`' one directional light with the cascades) is three's `DirectionalLight` with its node given by `registerNode`
// when this module loads (on `start.ts`'s import, before any material is built), as the carried lights' are (`carriedLights.ts`).
// Both parts of the one sun answer at the fragment (`sunReach.ts`) are laid on its colour here:
//   - the cloud's part on the colour node itself, so everything three builds from it carries it: the lit materials, the ground, the
//     far rings, and the colour the leaf cards' own sum reads (`gpuCard.ts`' `baseColorNode`);
//   - the solid part where a thing takes shadow, the cascades handed to it as what the near maps say at the fragment (a leaf card
//     hands them in itself, its share of its own tree's shade taken first), and where a thing takes none (a hologram, a far card) or
//     no map is drawn, without them: a tower's long shade falls on those all the same.
// Three asks a light for its shadow only where a thing takes shadow, which is why the node is one of its own. With nothing to say both
// parts are 1 to the bit (a branch a uniform skips), so the light is three's own; the light count, every light's id and its cast flag
// (three's key) are three's too, so nothing is built in play.
//
// **A world's second sun** is the world's own fill light, a plain directional light that casts no map (`throughLand`): what the land
// throws from its direction is laid on its colour.
//
// Nothing here is loaded on the WebGL path.
import * as THREE from 'three';
import { DirectionalLightNode } from 'three/webgpu';
import { renderGroup, uniform, vec4 } from 'three/tsl';
import { SUN_AT_FRAGMENT, sunReach } from './sunReach.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The last sun made (the proofs' way to the scene it lights: `light.parent`). */
export const CLOUD_SUN_LIGHT: { light: THREE.DirectionalLight | null } = { light: null };

/** The sun light, as it reaches what it lights (`sun.ts` makes its one light of this class). */
export class CloudSunLight extends THREE.DirectionalLight {
  constructor(color?: THREE.ColorRepresentation, intensity?: number) {
    super(color, intensity);
    CLOUD_SUN_LIGHT.light = this;
  }
}

/** What the node has built, for the report: how many light nodes were made (one per lights node three keeps). */
export const CLOUD_SUN_LIGHT_STATS = { nodes: 0 };

/** Three's directional light node with the sun answer's two parts on its colour. */
class CloudSunLightNode extends (DirectionalLightNode as Any) {
  /** The colour past what is solid where the near maps are looked up, and where they are not: made once a node each. */
  private shaded: Any = null;
  private open: Any = null;

  static get type(): string {
    return 'CloudSunLightNode';
  }

  constructor(light: Any = null) {
    super(light);
    // Three's colour uniform (written from the light's colour and intensity each frame), once a node, so a program holds one lookup.
    (this as Any).colorNode = (this as Any).colorNode.mul(sunReach(SUN_AT_FRAGMENT).cloud);
    CLOUD_SUN_LIGHT_STATS.nodes++;
  }

  setupShadow(builder: Any): void {
    super.setupShadow(builder);
    const self = this as Any;
    // No map drawn at all: `setupDirect` lays the land. That is asked of the renderer's own switch: the sun casts for good (`sun.ts`),
    // so three keeps the maps' node while Shadows are off, over maps nobody draws. A leaf card has put its own together already
    // (`getShadow`).
    if (self.shadowNode === null || builder.renderer.shadowMap.enabled === false || builder.context.getShadow) return;
    this.shaded ??= self.baseColorNode.mul(sunReach(SUN_AT_FRAGMENT, (vec4 as Any)(self.shadowNode).x).solid);
    self.colorNode = this.shaded;
  }

  setupDirect(builder: Any): Any {
    const self = this as Any;
    const direct = super.setupDirect(builder);
    if (self.light.castShadow && builder.object.receiveShadow && builder.renderer.shadowMap.enabled !== false) return direct;
    this.open ??= self.colorNode.mul(sunReach(SUN_AT_FRAGMENT).solid);
    direct.lightColor = this.open;
    return direct;
  }

  disposeShadow(): void {
    super.disposeShadow();
    this.shaded = null;
  }
}

(CloudSunLight as Any).registerNode(CloudSunLightNode);

/**
 * A light that is a world's second sun by day and the client's fill else: its colour times what the land lets through from its
 * direction (`LAND_U.suns[1]`, whose strength is nought while it is only the fill). Three's own hook for a light's colour, which three
 * then leaves to be written here, as it writes its own: once a frame, from the light's colour and intensity.
 */
export function throughLand(light: THREE.DirectionalLight): void {
  const colour = (uniform as Any)(new THREE.Color()).setGroup(renderGroup);
  colour.onFrameUpdate((_frame: Any, self: Any) => {
    self.value.copy(light.color).multiplyScalar(light.intensity);
  });
  (light as Any).colorNode = colour.mul(sunReach(SUN_AT_FRAGMENT, null, 2).solid);
}
