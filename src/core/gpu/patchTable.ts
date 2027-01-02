// The four private patches of three's WebGPU renderer the port carries (the GPU port's step 3, item 8), as a table: what
// each is called, its switch, the file that holds it, and the methods of three's it replaces or leans on, each named by
// the class it is a method of and the build file that class ships in. Nothing here is code that runs: the patches read
// it to say what they need before they touch anything (`patchApplies`), and `gpuPatches.test.ts` reads it to hold the
// text of every one of those methods in `node_modules/three` to a recorded hash, so an upgrade that moves one fails the
// test naming it. Imports nothing, so node loads it.
//
// The four, from the spike (`A:\swg3js\webgpu\tree`, commit 52106df):
//   shadow  `main.ts`'s shadowfix: an opaque caster's shadow program is made without its colour map; and two parts that are none of
//           the spike's: the program of a caster that brings no node of its own is told it carries none, so three refreshes it in a
//           cascade when something of the caster's own changed and not at every draw, and a caster refreshed by a bundle's replay
//           is refreshed with its own cut and alpha map;
//   still   `main.ts`'s stillfix: the same tell for a still thing's program in the scene's own passes;
//   warm    `q2Materials.ts`'s warm-up: what a pass would draw is listed by three's own walk (`compileAsync`'s synchronous
//           half, with `_createObjectPipeline` swapped for a list for one turn), each shadow pass with its override's
//           adjustments as they stood for each object, and each item built here, its pipeline made asynchronously;
//   stencil `q4Stencil.ts`'s `patchStencilBundles`: a render bundle has no stencil reference of its own, so the bundle's
//           encoder is given one that only notes what was asked, and each bundle is run on the pass with the reference
//           its own materials carry now (one reference a bundle, which the portal renderer's passes are), after the pass's
//           opaque draws and before its blended ones.
// And a fifth, the performance step's own (`drawCost.ts`, its switch `swg.gpu.draw.replay` rather than a patch switch):
//   replay  a bundle's replay asks three whether a render object needs refreshing only where the answer could be other than
//           "nothing", once its last full replay found none in need and nothing it depends on has moved since.
// And a sixth, pass 1's wave 4 (`patchBones.ts`, its switch `GPU_KEYS.boneStorage`):
//   bones   a skinned body skinned from the bone pool (`bonePool.ts`), keyed "pooled" where three keys its bone count, and
//           refreshed in full only where something of its own moved.
// And a seventh, pass 1's wave 5 (`patchMotion.ts`, its switch `GPU_MOTION.on`):
//   motion  the renderer's multi-output node following the target set (the motion output's node on a scene target that carries
//           it, none on any other), a see-through material's motion output blended to keep what is behind it, and the record of
//           a thing drawn where it stood told so.
// And an eighth, the packed pictures' (`patchNormals.ts`):
//   normals a material's program keyed on whether its normal map holds two channels, which three writes another way and leaves
//           out of the key; and every map of two read as a pair, blocks or plain, so they are one program's.
// And a ninth, which changes nothing of three's and stands on it all the same (`lampRound.ts`):
//   sheet   the lamps' shadow sheet drawn in one round through a camera a window, by a drawing pipeline of our own that three is
//           handed for the length of it, each camera's layers answering for the thing now drawn.

/** One method of three's: its class, its name, and the build file its class ships in. */
export interface ThreeMethod {
  /** The class it is a method of, as it is declared in the build file (`class Renderer {`). */
  cls: string;
  /** Its name as declared (`_getShadowNodes`). */
  method: string;
  /** The build file under `node_modules/three/build/` the class is in. */
  file: 'three.webgpu.js' | 'three.tsl.js';
}

export interface PatchEntry {
  /** The patch's name: the console's word for it and the key of its switch. */
  name: 'shadow' | 'still' | 'warm' | 'stencil' | 'replay' | 'bones' | 'motion' | 'normals' | 'sheet';
  /** The file under `src/core/gpu/` that holds it. */
  file: string;
  /** What it does, in a line, for the console. */
  does: string;
  /**
   * Methods of three's it replaces, on the renderer, its node manager or its backend, and never on a class but for the type a
   * texture is read as (`patchNormals.ts`): three keeps the one node that reads every material's normal map to itself.
   */
  replaces: ThreeMethod[];
  /** Methods whose behaviour it leans on without replacing them: a change to one changes what the patch means. */
  relies: ThreeMethod[];
}

/**
 * The three revision each patch was last read against: a patch applies on that one alone (pass 1, wave 2).
 * Three's development branch is `188dev` at every commit, so the commit is pinned by the lockfile (a tarball of three's
 * `577fb27`, held by its integrity) and each method a patch reaches by `gpuPatches.test.ts`'s hashes of the installed text.
 * At 577fb27 each was read against the build's text and proven by the node suites alone: the browser measures that should
 * decide each (on against off, by frame report, in play and by arrival) are owed, the wave's browser having been refused.
 * When the released 0.188.0 replaces it, each patch is read against it again and moved to `'188'` one by one.
 */
export const PATCH_REVISIONS: Readonly<Record<PatchEntry['name'], string>> = {
  shadow: '188dev',
  still: '188dev',
  warm: '188dev',
  stencil: '188dev',
  replay: '188dev',
  // Pass 1, wave 4: read against the development commit 577fb27 alone.
  bones: '188dev',
  // Pass 1, wave 5: read against the development commit 577fb27 alone.
  motion: '188dev',
  // Read against the development commit 577fb27 alone.
  normals: '188dev',
  // Read against the development commit 577fb27 alone.
  sheet: '188dev',
};

export const PATCH_TABLE: readonly PatchEntry[] = [
  {
    name: 'shadow',
    file: 'patchShadow.ts',
    does: "an opaque caster's shadow program made without its colour map; a caster that brings no node of its own refreshed in a cascade only when something of its own changed (its place, its shape, its body, its own material where its shadow reads it), not at every draw; a caster a bundle's replay refreshes is refreshed with its own cut and alpha map, not the last drawn one's",
    replaces: [
      { cls: 'Renderer', method: '_getShadowNodes', file: 'three.webgpu.js' },
      { cls: 'NodeManager', method: 'needsRefresh', file: 'three.webgpu.js' },
      { cls: 'NodeManager', method: 'updateForRender', file: 'three.webgpu.js' },
    ],
    relies: [
      { cls: 'Renderer', method: 'renderObject', file: 'three.webgpu.js' },
      // The program's observer, handed over (and the program made, where it is not yet) before the caster's own material stands
      // in the shared one's place for three's comparison; what that calls a node, and what it compares of a material.
      { cls: 'RenderObject', method: 'getMonitor', file: 'three.webgpu.js' },
      { cls: 'NodeMaterialObserver', method: 'needsRefresh', file: 'three.tsl.js' },
      { cls: 'NodeMaterialObserver', method: 'containsNode', file: 'three.tsl.js' },
      { cls: 'NodeMaterialObserver', method: 'getMaterialData', file: 'three.tsl.js' },
      { cls: 'NodeMaterialObserver', method: 'equals', file: 'three.tsl.js' },
      // The replay that refreshes a caster without putting its own on the shared material.
      { cls: 'Renderer', method: '_renderBundle', file: 'three.webgpu.js' },
    ],
  },
  {
    name: 'still',
    file: 'patchStill.ts',
    does: "a still thing's program in the scene's own passes told it carries no node (refreshed only when its material or object moved)",
    replaces: [{ cls: 'NodeManager', method: '_createNodeBuilderState', file: 'three.webgpu.js' }],
    relies: [{ cls: 'NodeMaterialObserver', method: 'needsRefresh', file: 'three.tsl.js' }],
  },
  {
    name: 'warm',
    file: 'patchWarm.ts',
    does: "what a pass and every sun cascade would draw listed by three's own walk and built ahead, each pipeline made asynchronously",
    replaces: [
      { cls: 'Renderer', method: '_createObjectPipeline', file: 'three.webgpu.js' },
      // Wrapped to count the pipelines three makes, by whether a draw (null) or a precompile (a list) asked for one.
      { cls: 'WebGPUBackend', method: 'createRenderPipeline', file: 'three.webgpu.js' },
    ],
    relies: [
      { cls: 'Renderer', method: 'compileAsync', file: 'three.webgpu.js' },
      { cls: 'Renderer', method: 'renderObject', file: 'three.webgpu.js' },
      { cls: 'Renderer', method: '_renderObjectDirect', file: 'three.webgpu.js' },
      { cls: 'Pipelines', method: 'getForRender', file: 'three.webgpu.js' },
      // A render object handed back where nothing of it is out of date (its item is stepped over), the render context kept for
      // each depth of nested renders (a cascade is listed one deep, as it is drawn), and the environment's key worked out once a
      // render id (the warm-up's builds between two pauses share one).
      { cls: 'RenderObjects', method: 'get', file: 'three.webgpu.js' },
      { cls: 'RenderContexts', method: 'get', file: 'three.webgpu.js' },
      { cls: 'Renderer', method: '_beginPreCompile', file: 'three.webgpu.js' },
      { cls: 'NodeManager', method: 'getCacheKey', file: 'three.webgpu.js' },
      { cls: 'NodeManager', method: 'updateGroup', file: 'three.webgpu.js' },
      // The clouds' consolidation, C1.1: what the warm-up built is counted and a failure read where three leaves it (`bindingCensus.ts`):
      // a refused render or compute pipeline's `error` set by its maker, its draws and dispatches stepped over, each stage's text and name.
      { cls: 'WebGPUPipelineUtils', method: 'createRenderPipeline', file: 'three.webgpu.js' },
      { cls: 'WebGPUPipelineUtils', method: 'createComputePipeline', file: 'three.webgpu.js' },
      { cls: 'WebGPUBackend', method: 'draw', file: 'three.webgpu.js' },
      { cls: 'WebGPUBackend', method: 'compute', file: 'three.webgpu.js' },
      { cls: 'Pipelines', method: 'getForCompute', file: 'three.webgpu.js' },
      // (A marked compute's pipeline read from three's map of them, `_pipelines.data`, the WeakMap `DataMap.get` fills.)
      { cls: 'DataMap', method: 'get', file: 'three.webgpu.js' },
    ],
  },
  {
    name: 'stencil',
    file: 'patchStencilBundles.ts',
    does: "a render bundle's stencil reference noted while it is recorded, and each bundle run on the pass with the reference its materials carry now, after the pass's opaque draws and before its blended ones",
    replaces: [
      { cls: 'WebGPUBackend', method: 'beginBundle', file: 'three.webgpu.js' },
      { cls: 'WebGPUBackend', method: 'finishBundle', file: 'three.webgpu.js' },
      { cls: 'WebGPUBackend', method: 'addBundle', file: 'three.webgpu.js' },
      { cls: 'WebGPUBackend', method: 'finishRender', file: 'three.webgpu.js' },
      { cls: 'Renderer', method: '_renderTransparents', file: 'three.webgpu.js' },
    ],
    relies: [
      { cls: 'Renderer', method: '_renderBundle', file: 'three.webgpu.js' },
      { cls: 'Renderer', method: '_renderScene', file: 'three.webgpu.js' },
      { cls: 'WebGPUBackend', method: 'draw', file: 'three.webgpu.js' },
    ],
  },
  {
    name: 'replay',
    file: 'patchReplay.ts',
    does: "a render bundle's replay asks three whether a render object needs refreshing only where the answer could be other than nothing, once its last full replay found none in need and nothing it depends on has moved",
    replaces: [
      // Each wrapped on the live renderer and called whole: neither is copied.
      { cls: 'Renderer', method: '_renderBundle', file: 'three.webgpu.js' },
      { cls: 'NodeManager', method: 'needsRefresh', file: 'three.webgpu.js' },
    ],
    relies: [
      { cls: 'Renderer', method: '_bundleNeedsUpdate', file: 'three.webgpu.js' },
      { cls: 'NodeMaterialObserver', method: 'needsRefresh', file: 'three.tsl.js' },
      { cls: 'NodeMaterialObserver', method: 'hasDynamicInstancing', file: 'three.tsl.js' },
      { cls: 'NodeMaterialObserver', method: 'equals', file: 'three.tsl.js' },
    ],
  },
  {
    name: 'bones',
    file: 'patchBones.ts',
    does: "a skinned body skinned from the bone pool (bonePool.ts: one storage buffer of every body's bones, body space, written once a frame): its render object keyed 'pooled' where three keys its bone count, its graph's position set up by three's own and then the pool's skinning, and refreshed in full only where something of its own moved",
    replaces: [
      // Each wrapped on the live node manager or library and called whole.
      { cls: 'NodeManager', method: 'getForRenderCacheKey', file: 'three.webgpu.js' },
      { cls: 'NodeManager', method: '_createNodeBuilderState', file: 'three.webgpu.js' },
      { cls: 'NodeManager', method: 'needsRefresh', file: 'three.webgpu.js' },
      { cls: 'NodeLibrary', method: 'fromMaterial', file: 'three.webgpu.js' },
      // Given, as an own method, to each node material built for a pooled body; three's own is run first.
      { cls: 'NodeMaterial', method: 'setupPosition', file: 'three.tsl.js' },
    ],
    relies: [
      // The key: three's own, worked out with the skeleton read as "pooled" (its bone count is the one place it reads one).
      { cls: 'RenderObject', method: 'getMaterialCacheKey', file: 'three.webgpu.js' },
      { cls: 'RenderObject', method: 'getCacheKey', file: 'three.webgpu.js' },
      { cls: 'NodeManager', method: 'getForRender', file: 'three.webgpu.js' },
      // Asks the key again as a render object's last user lets its graph go: handed the one the graph was filed under.
      { cls: 'NodeManager', method: 'delete', file: 'three.webgpu.js' },
      // Makes a render object again where its key moved (the scene's environment), its old one let go through the delete.
      { cls: 'RenderObjects', method: 'get', file: 'three.webgpu.js' },
      // Every material a node builder builds is handed over by the library (a node material as itself).
      { cls: 'NodeBuilder', method: 'prebuild', file: 'three.webgpu.js' },
      // The position set up in the vertex stage, and three's own skinning there (what the pooled one leaves out).
      { cls: 'NodeMaterial', method: 'setupVertex', file: 'three.tsl.js' },
      // The observer's animated rule, and the refresh it decides.
      { cls: 'NodeMaterialObserver', method: 'constructor', file: 'three.tsl.js' },
      { cls: 'NodeMaterialObserver', method: 'needsRefresh', file: 'three.tsl.js' },
      { cls: 'Renderer', method: '_renderObjectDirect', file: 'three.webgpu.js' },
      // A storage buffer is uploaded only as its version moves (the pool writes the card's copy itself).
      { cls: 'Bindings', method: '_update', file: 'three.webgpu.js' },
      { cls: 'WebGPUAttributeUtils', method: 'createAttribute', file: 'three.webgpu.js' },
    ],
  },
  {
    name: 'motion',
    file: 'patchMotion.ts',
    does: "with the effects on, every draw into the scene target writes its motion (motion.ts): the renderer's multi-output node follows the target set (ours on a scene target carrying the motion output, none on any other), and a see-through material's motion output keeps what is behind it (its colour blended nought and one) and takes the larger reactive (its alpha's max); and a thing drawn where it stood has its record told so, so that its next move is known",
    replaces: [
      // Each wrapped on the live renderer, its node manager or its backend's pipeline maker and called whole.
      { cls: 'Renderer', method: 'setRenderTarget', file: 'three.webgpu.js' },
      { cls: 'NodeManager', method: 'needsRefresh', file: 'three.webgpu.js' },
      { cls: 'WebGPUPipelineUtils', method: 'createRenderPipeline', file: 'three.webgpu.js' },
    ],
    relies: [
      // The renderer's node, set and read; and the render context keyed on its id (a build reads the renderer's node itself).
      { cls: 'Renderer', method: 'setMRT', file: 'three.webgpu.js' },
      { cls: 'Renderer', method: 'getMRT', file: 'three.webgpu.js' },
      { cls: 'RenderContexts', method: 'get', file: 'three.webgpu.js' },
      // The colour's node merged with the renderer's round a material's colour, and not round a fragment of its own.
      { cls: 'NodeMaterial', method: 'setup', file: 'three.tsl.js' },
      { cls: 'NodeMaterial', method: 'setupOutput', file: 'three.tsl.js' },
      // Each target's output by its texture's name; the merge keeps the renderer's node's outputs.
      { cls: 'MRTNode', method: 'setup', file: 'three.tsl.js' },
      { cls: 'MRTNode', method: 'merge', file: 'three.tsl.js' },
      // The pipeline's key: the material's blending and transparency, the targets' formats, never the node or its blends.
      { cls: 'WebGPUBackend', method: 'getRenderCacheKey', file: 'three.webgpu.js' },
      { cls: 'Pipelines', method: '_getRenderCacheKey', file: 'three.webgpu.js' },
      // An output's clear colour read off the context's node as a pass begins and as it clears.
      { cls: 'WebGPUBackend', method: 'beginRender', file: 'three.webgpu.js' },
      { cls: 'WebGPUBackend', method: 'clear', file: 'three.webgpu.js' },
      // The renderer's node is no node of a material's: the observer's refresh rule is unmoved by it.
      { cls: 'NodeMaterialObserver', method: 'containsNode', file: 'three.tsl.js' },
      // An observer is a program's: of the things drawn with it in a render, the first alone is asked its updates where nothing moved.
      { cls: 'NodeMaterialObserver', method: 'needsRefresh', file: 'three.tsl.js' },
      // A shadow map is drawn with the renderer's node taken off and put back.
      { cls: 'ShadowNode', method: 'updateShadow', file: 'three.tsl.js' },
      // An object uniform written only at a full refresh, the refresh decided at every draw.
      { cls: 'Renderer', method: '_renderObjectDirect', file: 'three.webgpu.js' },
    ],
  },
  {
    name: 'normals',
    file: 'patchNormals.ts',
    does: "a material's program keyed on whether its normal map holds two channels (a packed one) or three, so the two never share the program three writes for one of them; and a map of two read as a pair whether it is blocks or not, so those share one",
    // Each wrapped and called whole, the first on the live node manager.
    replaces: [
      { cls: 'NodeManager', method: 'getCustomProgramCacheKey', file: 'three.webgpu.js' },
      { cls: 'TextureNode', method: 'generateNodeType', file: 'three.tsl.js' },
    ],
    relies: [
      // The key it goes into, which takes a texture by how it is mapped and filtered and never by its format.
      { cls: 'RenderObject', method: 'getMaterialCacheKey', file: 'three.webgpu.js' },
      // Where three reads the format, and what it writes for each of the two.
      { cls: 'MaterialNode', method: 'setup', file: 'three.tsl.js' },
      { cls: 'NormalMapNode', method: 'setup', file: 'three.tsl.js' },
    ],
  },
  {
    name: 'sheet',
    file: 'lampRound.ts',
    does: "the rooms' lamps' shadows drawn in one round: one camera a window of their sheet, each thing looked up, refreshed and bound once and drawn into the windows it stands in, by a drawing pipeline of our own in place of three's walk for the length of it",
    // On a pipeline of our own, which takes the place of three's for that one render.
    replaces: [
      { cls: 'StandardDrawingPipeline', method: 'begin', file: 'three.webgpu.js' },
      { cls: 'StandardDrawingPipeline', method: 'project', file: 'three.webgpu.js' },
    ],
    relies: [
      // The render: which of the pipeline's methods it asks and when, the opaque list drawn first and in the order it was filled
      // where nothing is sorted, each thing handed to our own function; and what three hands on from there.
      { cls: 'Renderer', method: '_renderScene', file: 'three.webgpu.js' },
      { cls: 'Renderer', method: '_renderObjects', file: 'three.webgpu.js' },
      { cls: 'RenderList', method: 'push', file: 'three.webgpu.js' },
      { cls: 'Renderer', method: 'renderObject', file: 'three.webgpu.js' },
      // The cameras' matrices left as they are written where a camera says it stands in the page's own depth already.
      { cls: 'Renderer', method: '_updateCamera', file: 'three.webgpu.js' },
      // A draw for every camera whose layers see the thing, in that camera's own part of the picture.
      { cls: 'WebGPUBackend', method: 'draw', file: 'three.webgpu.js' },
      // The number of cameras in a thing's key, and the render context of a picture with depth alone.
      { cls: 'RenderObject', method: 'getDynamicCacheKey', file: 'three.webgpu.js' },
      { cls: 'RenderContexts', method: 'get', file: 'three.webgpu.js' },
    ],
  },
];

/** The private fields and methods each patch reaches on a live renderer, checked before it is applied (`patchApplies`). */
export const PATCH_NEEDS: Readonly<Record<PatchEntry['name'], readonly string[]>> = {
  shadow: ['_getShadowNodes', '_nodes.needsRefresh', '_nodes.updateForRender'],
  still: ['_nodes._createNodeBuilderState'],
  warm: ['_createObjectPipeline', '_callDepth', '_objects.get', '_geometries.updateForRender', '_nodes.updateForRender', '_bindings.updateForRender', '_pipelines.get', '_pipelines.getForRender', 'backend.createRenderPipeline'],
  stencil: ['backend.beginBundle', 'backend.finishBundle', 'backend.addBundle', 'backend.finishRender', 'backend.get', '_renderTransparents'],
  replay: ['_renderBundle', '_bundleNeedsUpdate', '_bundles.get', 'backend.get', '_nodes.needsRefresh', 'getRenderTarget', 'getOutputRenderTarget', 'getCanvasTarget', 'getMRT'],
  bones: ['_nodes.getForRenderCacheKey', '_nodes._createNodeBuilderState', '_nodes.needsRefresh', 'library.fromMaterial', 'backend.get', 'backend.device.queue.writeBuffer'],
  motion: ['setRenderTarget', 'getRenderTarget', 'setMRT', 'getMRT', '_nodes.needsRefresh', 'backend.pipelineUtils.createRenderPipeline'],
  normals: ['_nodes.getCustomProgramCacheKey'],
  sheet: ['drawingPipeline.begin', 'drawingPipeline.project', 'setRenderObjectFunction', 'getRenderObjectFunction', 'renderObject', 'render'],
};

/**
 * Whether a patch may be applied to this renderer: three's revision is the one it was written against and every private
 * method and count it reaches is there. Answers null when it may, or why not in words.
 */
export function patchApplies(name: PatchEntry['name'], revision: string, renderer: Record<string, unknown>): string | null {
  const own = PATCH_REVISIONS[name];
  if (revision !== own) return `three is r${revision}, the patch was proven on r${own}`;
  for (const path of PATCH_NEEDS[name]) {
    let o: unknown = renderer;
    for (const k of path.split('.')) o = o === null || o === undefined ? undefined : (o as Record<string, unknown>)[k];
    if (typeof o !== 'function' && typeof o !== 'number') return `three has no ${path}`;
  }
  return null;
}
