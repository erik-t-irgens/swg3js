// The sun's cascaded shadows on WebGPU (the GPU port's step 3): one directional light with three's `CSMShadowNode`,
// standing in for the classic cascades' three lights, which the world keeps (every reader of the cascades still reads
// them) and hides from the WebGPU renderer.
//
// The classic cascades (`CSM.js`) are still made and updated each frame on WebGPU: the world reads their breaks, boxes and
// direction everywhere. This sun copies from them every frame: the direction (`lightDirection`), the colour and intensity
// of their first light (all three carry the same), the shadow's darkness, and each cascade's bias, normal bias, softness
// (`radius`) and depth range onto the matching cascade light three's node made (they are clones of the sun's shadow made
// once, so a later write to the sun's own shadow would never reach them). The splits are the game's own
// (`shadowSplits.ts` through `customSplitsCallback`), the reach the shadow distance, the map the setting's size.
//
// Three's own bias applies on WebGPU: the sun-shadow-bias hold (`threeHolds.ts`) is a WebGL chunk's and has no node twin.
// The cascades are fitted to the game's camera, handed over at once (`_init`), so a pass drawn with another camera (a
// preview's, a compile's) never fits them to itself.
//
// Since pass 1's third wave the node is `HeldCsmShadowNode` (`heldCsm.ts`), three's node run by the world's own holds:
// the middle and far cascades drawn by age and held where their maps were drawn, as WebGL's are, decided once a game frame
// (`arm`, `hold`). Only at the revision of three it was read against (`heldCsmApplies`); on any other three's plain node
// draws every cascade every frame, as before, and the runtime says so (`forced`).

import * as THREE from 'three';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { reference, renderGroup } from 'three/tsl';
import { leafBiasNode } from './gpuCard.ts';
import { HeldCsmShadowNode, heldCsmApplies } from './heldCsm.ts';
import { LOOKS_AT_LOAD } from './looks.ts';
import { rebindTextures, type RebindWords } from './swapTexture.ts';
import { fillCascades, luminanceOf } from '../fx/lights.ts';
import { FX_LAYERS } from '../fxRegistry.ts';
import type { GpuSun, GpuSunOptions } from '../gpuSwitch.ts';
// The sun as it reaches what it lights (its node registered as the module loads) and the clouds' shadow's own frame.
import { CloudSunLight, throughLand } from './cloudSunLight.ts';
import { SUN_CAM, cloudSunHold } from '../../sky/clouds/cloudSun.ts';
import { SHAFT_SUN } from '../../sky/air/airShafts.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** How far the sun stands back from its target along its direction: any distance, a directional light's place is its direction. */
const SUN_BACK = 100;

/**
 * The layers each cascade's camera sees: the world's (0) and the actors' (31, `ACTOR_LAYER` in `portalRender.ts`), which is what
 * the world's own pass sees, and with them what is drawn into shadow maps and in no view (`FX_LAYERS.shadowOnly`): a body's one
 * shape for its shadow, and the head that first person hides. Said here because three hands a shadow's camera the layers of the
 * camera it draws for wherever it has none of its own, and no view's camera may see that last one.
 */
export const SUN_SEES = 1 | (1 << 31) | (1 << FX_LAYERS.shadowOnly);

/**
 * Each cascade's map made again at its own shadow's size, all in one go, and every bind group that held one's depth (the one
 * texture of a map's that anything binds) made again over the new one, in the picture or out of it (`swapTexture.ts`): answers
 * what moved. Kept out of `sync`, so that no frame pays for the closure.
 */
function remakeMaps(renderer: Any, own: readonly { shadow: THREE.DirectionalLightShadow }[], nodes: readonly { shadowMap?: THREE.RenderTarget | null }[]): RebindWords | null {
  const maps: { map: THREE.RenderTarget; size: THREE.Vector2 }[] = [];
  for (let i = 0; i < own.length; i++) {
    const map = nodes[i]?.shadowMap;
    if (map) maps.push({ map, size: own[i].shadow.mapSize });
  }
  const depths = maps.map((m) => m.map.depthTexture);
  return rebindTextures(renderer, depths, () => {
    for (const { map, size } of maps) map.setSize(size.x, size.y, map.depth);
    return depths;
  });
}

export function makeSun(renderer: Any, scene: THREE.Scene, camera: THREE.PerspectiveCamera, opts: GpuSunOptions): GpuSun {
  const light = new CloudSunLight(0xffffff, 0);
  light.name = 'gpu sun';
  // The one light the leaf cards take as the sun (`gpuCard.ts`): its direction and its cascades' shadow feed their sum.
  light.userData.swgSun = true;
  // For good: Shadows off is the renderer's own switch alone (`World.setShadowsEnabled`), which three builds by. Three also writes
  // down, at a thing's first draw into any pass, how many lights cast, and is never told to write it again for the shadow maps'
  // own draws: a sun that casts none for a while leaves notes that say nought, and three throws at them once it casts again.
  light.castShadow = true;
  light.shadow.mapSize.set(opts.mapSize, opts.mapSize);
  // The held node at the revision it was read against, three's plain node at any other (pass 1, wave 3).
  const notHeld = heldCsmApplies(THREE.REVISION);
  const data = { cascades: 3, maxFar: opts.maxFar, mode: 'custom' as const, customSplitsCallback: opts.splits, lightMargin: opts.lightMargin };
  const node: Any = notHeld === null ? new HeldCsmShadowNode(light, data) : new CSMShadowNode(light, data);
  // The cascades fade into each other, as the classic cascades do (`csm.fade = true` in the world).
  node.fade = true;
  // The near maps, which the light's own node puts together with everything else that is solid (`cloudSunLight.ts`).
  (light.shadow as Any).shadowNode = node;
  if (opts.second) throughLand(opts.second);
  scene.add(light, light.target);
  // The node reads the camera's projection as reversed when the renderer draws reversed, and three turns a camera reversed
  // only at its first draw: fitted before that, every cascade's box came out of a projection read the wrong way round
  // (14.6 km, 0.1 m and 0.3 m, and the near ground all in shadow). Turned now, as the renderer would, then fitted.
  if (renderer.reversedDepthBuffer === true && camera.reversedDepth !== true) {
    (camera as Any)._reversedDepth = true;
    camera.updateProjectionMatrix();
  }
  if (typeof node._init === 'function') node._init({ camera, renderer });
  for (const l of node.lights as { shadow: THREE.DirectionalLightShadow }[]) l.shadow.camera.layers.mask = SUN_SEES;
  // Each cascade's bias raised by the leaf cards' acne floor where a card asks for it (`gpuCard.ts`, step 4): nought, and so
  // the cascade's own bias to the bit, in every other material's lookup. Only with the leaf cards' part taken in at load.
  if (LOOKS_AT_LOAD.card) for (const l of node.lights as { shadow: Any }[]) l.shadow.biasNode = leafBiasNode(reference('bias', 'float', l.shadow).setGroup(renderGroup));
  // The light shafts in the haze read these maps too (`airShafts.ts`).
  SHAFT_SUN.node = node;
  SHAFT_SUN.light = light;
  let fittedReversed = camera.reversedDepth === true;
  // What the maps' last remaking at another size moved, for the console; null until one, or where three's records were out of reach.
  let remade: RebindWords | null = null;
  const sun: GpuSun = {
    light,
    holds: notHeld === null,
    notHeld,
    hold(h, movers, counted) {
      if (notHeld !== null) return false;
      (node as HeldCsmShadowNode)._heldAttach(h, movers, counted);
      return true;
    },
    arm(now) {
      if (notHeld === null) (node as HeldCsmShadowNode)._heldArm(now);
    },
    sync(cascades, cam) {
      // (Row 24a's item 8: a frame the clouds' pass wrote nothing in the frame before stands the clouds' shadow down; else its
      // uniforms, written after the last frame's scene, are moved onto this frame's camera before anything is drawn.)
      SUN_CAM[0] = cam.position.x;
      SUN_CAM[1] = cam.position.y;
      SUN_CAM[2] = cam.position.z;
      cloudSunHold();
      const lights = cascades.lights;
      const first = lights[0];
      if (first) {
        light.color.copy(first.color);
        light.intensity = first.intensity;
        light.shadow.intensity = first.shadow.intensity;
      }
      // The light at the camera, standing back along the direction the light comes from.
      light.target.position.copy(cam.position);
      light.position.copy(cam.position).addScaledVector(cascades.lightDirection, -SUN_BACK);
      // How far toward the sun the maps look for what throws a shade: read at each frame's fit of the boxes, so it asks for no other.
      node.lightMargin = cascades.lightMargin;
      // The reach moved (the shadow distance), or the camera's projection turned since the fit: the cascades fitted again.
      if (node.maxFar !== cascades.maxFar || (cam.reversedDepth === true) !== fittedReversed) {
        node.maxFar = cascades.maxFar;
        fittedReversed = cam.reversedDepth === true;
        if (node.camera) node.updateFrustums();
      }
      const own = node.lights as { shadow: THREE.DirectionalLightShadow }[];
      // The maps' size moved in play (the Shadow resolution row, the quality tiers). They are made again here, before anything
      // draws, with every bind group that holds one (`remakeMaps`): left to three, a thing out of the picture would come back
      // drawing with a destroyed map. The sun's own size marks the move and is what three's observer reads; the bundles replay
      // the groups they were recorded with, so they are told (`resized`).
      const size = first ? first.shadow.mapSize.x : light.shadow.mapSize.x;
      if (light.shadow.mapSize.x !== size) {
        light.shadow.mapSize.set(size, first!.shadow.mapSize.y);
        for (let i = 0; i < own.length && i < lights.length; i++) own[i].shadow.mapSize.copy(lights[i].shadow.mapSize);
        remade = remakeMaps(renderer, own, node._shadowNodes ?? []);
        opts.resized?.();
      }
      for (let i = 0; i < own.length && i < lights.length; i++) {
        const from = lights[i].shadow;
        const to = own[i].shadow;
        to.bias = from.bias;
        to.normalBias = from.normalBias;
        to.radius = from.radius;
        to.intensity = from.intensity;
        const fc = from.camera;
        const tc = to.camera;
        if (tc.near !== fc.near || tc.far !== fc.far) {
          tc.near = fc.near;
          tc.far = fc.far;
          tc.updateProjectionMatrix();
        }
      }
    },
    frustums() {
      if (node.camera) node.updateFrustums();
    },
    fillFx(sky, cascades, r, range) {
      // The classic cascades are hidden on WebGPU (`visible` false) and their maps never drawn: the sun the effects read is
      // this light, synced from them, and its cascades three's node's own, over that node's own splits.
      const on = light.visible && light.intensity > 0;
      sky.sun.direction.copy(cascades.lightDirection).negate().normalize();
      sky.sun.color.copy(light.color).multiplyScalar(on ? light.intensity : 0);
      sky.sun.luminance = on ? luminanceOf(light.color, light.intensity) : 0;
      fillCascades(sky.cascades, r, node.lights as THREE.DirectionalLight[], node.breaks as number[], range, cascades.fade);
    },
    describe() {
      const own = (node.lights ?? []) as { position: THREE.Vector3; shadow: THREE.DirectionalLightShadow }[];
      return {
        intensity: Number(light.intensity.toFixed(3)),
        castShadow: light.castShadow,
        direction: light.target.position.clone().sub(light.position).normalize().toArray().map((v) => Number(v.toFixed(3))),
        maxFar: node.maxFar,
        breaks: (node.breaks as number[]).map((b) => Number(b.toFixed(4))),
        fade: node.fade,
        remade,
        // Pass 1, wave 3: the holds on three's cascades (decisions a game frame, renders that reached the node, draws).
        hold: notHeld === null ? (node as HeldCsmShadowNode)._heldReport() : notHeld,
        cascades: own.map((l) => {
          const c = l.shadow.camera;
          return { box: Number((c.right - c.left).toFixed(1)), near: c.near, far: Number(c.far.toFixed(1)), bias: Number(l.shadow.bias.toFixed(6)), normalBias: Number(l.shadow.normalBias.toFixed(4)), radius: l.shadow.radius, mapSize: l.shadow.mapSize.x, map: !!(l.shadow as unknown as { map: unknown }).map };
        }),
      };
    },
    node,
    dispose() {
      if (SHAFT_SUN.node === node) SHAFT_SUN.node = SHAFT_SUN.light = null;
      node.dispose?.();
      light.removeFromParent();
      light.target.removeFromParent();
      light.dispose();
    },
  };
  return sun;
}
