// The first of the port's four private patches of three (the GPU port's step 3, item 8; `patchTable.ts`): the spike's
// shadowfix (`A:\swg3js\webgpu\tree\src\spike\webgpu\main.ts`, commit 52106df), its first part, a second that says when a caster is
// written again, and a third that mends a fault of three's own; on WebGPU alone and only where `patchApplies` says three is the
// revision it was written for.
//
//  1. `Renderer._getShadowNodes`: three makes every caster's shadow program sample its colour map's alpha whenever the
//     material has a map, cut out or not. An opaque material with no alpha test, no alpha map, not transparent and no node
//     of its own casts its whole surface whatever the map's alpha says, so its shadow nodes are answered with no colour
//     node: the shadow program reads no texture, and every such caster shares one shadow program.
//  2. `NodeManager.needsRefresh`: three's shadow material always carries a colour node (a constant where the caster has no
//     map), and three's observer calls any program carrying a node dynamic, so every caster in every cascade was refreshed (its
//     nodes, bindings and geometry walked) at every draw. So the caster's own material is asked: where it brings no node of its
//     own, the only one is three's, its program is told it carries none, and three's own comparison decides (a moved matrix, a
//     changed attribute, body or picture). A caster that brings one (a place moved by the clock) is refreshed as three does it.
//     What is compared is the caster's own material too, never the shared one: that one stands as whoever was drawn last left
//     it, and three looks at it once a pass, so a leaf and a coat at the head of the pass in turn would refresh every caster in
//     it. An opaque caster's shadow reads nothing of its material, so there is nothing to compare; one with a cut, an alpha map
//     or a displacement is compared by its own. A pooled body's bones are no reason to refresh: they are sent once a frame
//     (`bonePool.ts`), and one whose place in the list moved is refreshed by `patchBones.ts`.
//  3. `NodeManager.updateForRender`: every caster of a cascade is drawn with the one shadow material, and three puts each
//     caster's own cut (`alphaTest`) and alpha map on it as it draws that caster (`Renderer.renderObject`) and leaves the last
//     one's there. A bundle's replay (`Renderer._renderBundle`) draws nothing through that: a caster it finds in need of a
//     refresh had its cut written from whoever was drawn last, so behind an opaque one a tree's became nought and its leaves
//     cast whole cards until its next refresh. So for as long as three reads a caster's values off the shared material, that
//     caster's own are on it, and what stood there is put back.
//
// Its switch (`SHADOW_PATCH.on`, `gpu({ patches: { shadow: false } })`, `localStorage['swg.gpu.patch.shadow'] = '0'` at
// load) is live: the second part gives each program three's own word again the next time it is asked about, and the first
// answers three's own record again, which makes each opaque caster's shadow program again (pipelines made in play, said so).
// The third part has none: without it the picture is wrong.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The switch, and what it has done: programs told they carry no node, and opaque casters answered with no colour node. */
export const SHADOW_PATCH = { on: true, applied: false, why: '' as string, told: 0, plainCasters: 0 };

export function setShadowPatch(on: boolean): void {
  SHADOW_PATCH.on = on;
}

/** What stands for an opaque caster's material while three compares: nothing of it reaches its shadow, so nothing can change. */
const NOTHING = Object.freeze({});

/** Whether a caster's own material brings a node into its shadow (what `Renderer.renderObject` and `_getShadowNodes` take of it). */
const bringsNode = (m: Any): boolean => !!(m.positionNode || m.castShadowPositionNode || m.depthNode || m.colorNode || m.castShadowNode || m.maskNode || m.maskShadowNode);

/** Whether a caster with no node of its own casts its whole surface, whatever its pictures hold. */
const opaque = (m: Any): boolean => !(m.alphaTest > 0 || m.transparent === true || m.alphaMap);

export function installShadowPatch(renderer: Any): void {
  // 1. The shadow nodes of an opaque caster, with no colour node.
  const shadowNodes = renderer._getShadowNodes.bind(renderer);
  const plainOf = new WeakMap<object, object>();
  renderer._getShadowNodes = (material: Any) => {
    const c = shadowNodes(material);
    if (!SHADOW_PATCH.on) return c;
    if (c.colorNode === null || !opaque(material) || material.colorNode || material.maskNode || material.maskShadowNode || material.castShadowNode) return c;
    let p = plainOf.get(c);
    if (!p) {
      plainOf.set(c, (p = { version: c.version, colorNode: null, depthNode: c.depthNode, positionNode: c.positionNode }));
      SHADOW_PATCH.plainCasters++;
    }
    return p;
  };
  // 2. A caster that brings no node is refreshed when something of its own changed.
  const N = renderer._nodes;
  /** A shadow program's observer: whether its casters bring no node (one program's all bring the same, or it is not one program). */
  const threesAlone = new WeakMap<object, boolean>();
  const ask = N.needsRefresh;
  N.needsRefresh = function (this: Any, ro: Any): number {
    const own = ro._sourceMaterial;
    const shared = ro.material;
    if (own === null || own === undefined || shared.isShadowPassMaterial !== true) return ask.call(this, ro);
    // Before the shared material is stood aside: a program not made yet is made by this, from that one.
    const watch = ro.getMonitor();
    let alone = threesAlone.get(watch);
    if (alone === undefined) {
      alone = !bringsNode(own);
      threesAlone.set(watch, alone);
      if (alone) SHADOW_PATCH.told++;
    }
    if (!alone) return ask.call(this, ro);
    watch.hasNode = !SHADOW_PATCH.on;
    if (watch.hasNode) return ask.call(this, ro);
    ro.material = opaque(own) && !own.displacementMap ? NOTHING : own;
    const told = ask.call(this, ro);
    ro.material = shared;
    return told;
  };
  // 3. What a caster is refreshed with is its own.
  const refresh = N.updateForRender;
  N.updateForRender = function (this: Any, ro: Any): void {
    const own = ro._sourceMaterial;
    if (own === null || own === undefined) return refresh.call(this, ro);
    const shared = ro.material;
    const cut = shared._alphaTest;
    const map = shared.alphaMap;
    // The cut goes in under its setter's own field, as three does it, so the material's version does not move.
    shared._alphaTest = own.alphaTest;
    shared.alphaMap = own.alphaMap;
    refresh.call(this, ro);
    shared._alphaTest = cut;
    shared.alphaMap = map;
  };
  SHADOW_PATCH.applied = true;
}
