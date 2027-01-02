// The seventh of the port's private patches of three (pass 1, wave 5; `patchTable.ts`): the motion output (`motion.ts`) drawn
// by three. Only where `patchApplies` says three is the revision it was read against; its switch is `GPU_MOTION.on` (read at load
// from `localStorage['swg.gpu.motion']`, moved live by `__debug.gpu({ motion })`, which makes the effects chain again), read
// where a chain's scene target is made: with it off the target has one output and nothing here does anything.
//
// Three of three's methods are wrapped on the live renderer, its node manager and its backend's pipeline maker, never on a
// prototype, and three's own is called whole; none is copied:
//  - `Renderer.setRenderTarget`: three keys a render context, and builds every node graph's outputs, on the renderer's own
//    multi-output node (`getMRT`), which is one for every target. So the node follows the target: set to a scene target that
//    carries the motion output, the renderer's node is ours; set to any other (a shadow map, a chain buffer, the canvas, a
//    reflection's cube), it is taken off where it is ours. Three's shadow node and its precompile save and put back the
//    renderer's node themselves (`resetRendererState`, `restoreRendererState`), which agrees with it.
//  - `WebGPUPipelineUtils.createRenderPipeline`: three reads each output's blend off the render context's node, and has no blend
//    an output of a material's own, so the node's answer for the motion output is told, for the synchronous part of the call in
//    which three reads it, whether the material three blends (`seeThrough`, three's own rule over the material's blending and
//    transparency). Both are in the pipeline's key (`WebGPUBackend.getRenderCacheKey`), which carries neither the node nor its
//    blends: two draws three would take for one pipeline never want the motion output blended two ways.
//  - `NodeManager.needsRefresh`, three's question at every draw: what is drawn into a motion target and had not moved has its
//    record told so (`moverStood`), so that its next move is known for a change from there. What the bundles hold never moves.

import { RenderObjectRefreshType } from 'three/webgpu';
import { MOTION, MOTION_STATS, PIPELINE_NOW, isMotionTarget, motionMrt, moverStood, seeThrough } from './motion.ts';
import { isSeeWorld, layerKindOf } from '../../sky/air/airHazeMath.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** How many see-through pipelines are named for the census. */
const NAMED = 48;

/** The patch on a live renderer (`patches.ts`, once `patchApplies` said yes). */
export function installMotionPatch(renderer: Any): void {
  const node = motionMrt();
  // The renderer's multi-output node follows the target: ours on a motion target, taken off any other.
  const setTarget = renderer.setRenderTarget;
  renderer.setRenderTarget = function (this: Any, target: Any, face?: number, mip?: number): Any {
    const r = setTarget.call(this, target, face, mip);
    if (isMotionTarget(target)) {
      if (this.getMRT() !== node) this.setMRT(node);
    } else if (this.getMRT() === node) this.setMRT(null);
    return r;
  };
  // Each output's blend read as three makes a pipeline: the motion output's kept by a see-through material.
  const utils = renderer.backend.pipelineUtils;
  const make = utils.createRenderPipeline;
  utils.createRenderPipeline = function (this: Any, renderObject: Any, promises: Any): Any {
    if (renderObject?.context?.mrt !== node) return make.call(this, renderObject, promises);
    const m = renderObject.material;
    const see = seeThrough(m);
    MOTION_STATS.pipelines++;
    if (see) {
      MOTION_STATS.seeThrough++;
      if (MOTION_STATS.seeThroughNames.length < NAMED) MOTION_STATS.seeThroughNames.push(`${m?.name || m?.type || '?'} on ${renderObject.object?.name || renderObject.object?.type || '?'}`);
    }
    PIPELINE_NOW.seeThrough = see;
    // Pass 2, wave 1: how the draw goes into our sky's see-through layer, which the layer's blend reads (`airSee.ts`).
    // Pass 3, wave 2 (maker B): a draw at infinity (`SKY_BEHIND`, in three's key) keeps the layer as it is (`keep`).
    PIPELINE_NOW.see = layerKindOf(m);
    // The see-through wave: whether it is the world's own see-through surface (`SEE_WORLD`, the water), which the world share blends
    // apart (`seeWorldBlendOf`); the mark builds a program of its own, so it keys the pipeline too.
    PIPELINE_NOW.world = isSeeWorld(m);
    try {
      return make.call(this, renderObject, promises);
    } finally {
      PIPELINE_NOW.seeThrough = false;
      PIPELINE_NOW.see = 'solid';
      PIPELINE_NOW.world = false;
    }
  };
  // Every draw of a thing that stands where it stood, told to its record.
  const full = (RenderObjectRefreshType as Any).FULL;
  const nodes = renderer._nodes;
  const ask = nodes.needsRefresh;
  nodes.needsRefresh = function (this: Any, ro: Any): number {
    const r = ask.call(this, ro);
    if (r !== full && ro.bundle === null && ro.context.mrt === node) moverStood(ro);
    return r;
  };
  MOTION.applied = true;
  MOTION.why = '';
}
