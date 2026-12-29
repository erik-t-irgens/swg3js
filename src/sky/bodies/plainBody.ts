// A body of a space zone in true orbit with no look to be drawn in (its look not ready by the screen's end, or none given): a
// plain sphere in its colour, or in SWG's picture of it, lit by its own star. A scene's lamp cannot light it: the lamp stands for
// the light on the ships, which the world's shadow takes, and a moon hanging in full sun beyond that shadow would go dark with them.
//
// It is what three's own matte material gives for one sun and nothing else: the colour times the star's light over pi times the
// cosine of the angle to the star.
import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { markMotion } from '../../core/gpu/motion.ts';
import type { PlainLight } from '../../space/zoneFrame.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const { dot, materialColor, normalWorld, normalize, uniform, vec4 } = TSL as Any;

/** The sphere's material and the two vectors its light is written into each frame. */
export interface PlainBody extends PlainLight {
  readonly material: THREE.Material;
}

export function plainBody(colour: string | number, map: THREE.Texture | null): PlainBody {
  const sun = new THREE.Vector3(0.5, 0.5, 0.5);
  const light = new THREE.Vector3(0.5, 0.5, 0.5);
  const m = new MeshBasicNodeMaterial() as Any;
  m.name = 'gpu: space planet (plain)';
  m.fog = false;
  m.depthWrite = false;
  m.color.set(colour);
  m.map = map;
  // (kept out of the shadow cascades: no light of the scene's reaches it)
  m.userData.unlit = true;
  m.colorNode = vec4(materialColor.rgb.mul(uniform(light)).mul(dot(normalize(normalWorld), uniform(sun)).max(0.0)), 1.0);
  return { material: markMotion(m, 'sky') as THREE.Material, sun, light };
}
