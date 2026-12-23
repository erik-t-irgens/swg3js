// A texture three binds, replaced in play by another (the haze volume made again at a test size, `airTables.ts`), with no draw
// left binding the old one once it is destroyed.
//
// Why it is needed (small fixes 1's haze dials, 19 Dec): three destroys a disposed texture at once (`Textures._destroyTexture`)
// and, for the bind groups it lists as holding it, only clears their caches, counting on each to be made again at its render
// object's next `Bindings._update`. Three runs that update only where its change monitor refreshes a render object in full
// (`NodeMaterialObserver.needsRefresh`); a classic material that moved nothing of its own is refreshed in part (its shared
// buffers alone) and keeps the bind group it had. The scene's fog node reads the haze volume in every see-through classic
// material (`airHaze.ts`' `HazeFogNode`), so the sea's draw went on binding the destroyed volume, and every submit of the scene's
// pass failed validation: the scene went black but for the clouds, and stayed so with the dial put back.
//
// So every bind group three lists as holding the old texture is made again over the new one here, before the old one is let go:
// each binding that held the old texture takes the new one (three's own setter, its sampler and its generation as three's update
// would set them), the group is listed under the new texture (so the new one's dispose finds it in turn), and its GPU group is
// made again from its bindings as they stand (three's backend's own maker: no buffer is written). A render object three refreshes
// then finds its binding already the new texture's; one it does not, draws the new group. Reaches three's private record of a
// texture's bind groups and its backend's bind group maker (both held by `swapTexture.test.ts` to their text in the installed
// three); where either is missing it answers null and touches nothing.
//
// A group with a binding that holds no texture is not made again here. A page resize lets go of the page-sized pictures and
// three empties every binding that held one, mending each group at its render object's next full update; a graph built ahead
// and not drawn since (the haze's half-size pass) stands with its bindings empty until then. Three's maker throws on such a
// binding, part way through the one group description it fills for every group, and every group made after it in the session
// carried what the throw left there: the world was gone until a reload. The group takes the new texture with nothing said of
// its generation, so three finds it moved, and is left for three to make whole at that next update. It is never one a draw
// goes on binding as it stands: that group would hold a picture the resize destroyed, whatever is swapped here.
//
// The nodes made over such a texture are held here too (`HeldNodes`), weakly, so the texture made again reaches every one alive.
//
// No three's build here and no DOM: node runs it over stand-ins of three's records (`swapTexture.test.ts`).

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What the last swap did, for the console: the groups made again, the bindings moved to the new texture, and the groups left for three to make. */
export interface RebindWords {
  groups: number;
  bindings: number;
  left: number;
}

/**
 * Every bind group `renderer` lists as holding `from` made again over `to` (or, with a binding a resize has emptied, handed it
 * and left for three to make): answers how many groups and bindings moved, or null where the renderer lacks the records and
 * makers this reaches (nothing is then touched). Call it with both textures alive, every node that read `from` already reading
 * `to`, and dispose `from` after it.
 */
export function rebindTexture(renderer: Any, from: Any, to: Any): RebindWords | null {
  const textures = renderer ? renderer._textures : null;
  const backend = renderer ? renderer.backend : null;
  if (!textures || typeof textures.has !== 'function' || typeof textures.get !== 'function' || typeof textures.updateTexture !== 'function' || typeof textures.updateSampler !== 'function') return null;
  if (!backend || typeof backend.updateBindings !== 'function') return null;
  const out: RebindWords = { groups: 0, bindings: 0, left: 0 };
  if (!textures.has(from)) return out;
  const groups: Set<Any> | undefined = textures.get(from).bindGroups;
  if (!groups || groups.size === 0) return out;
  // The new texture made on the card now (three makes a storage texture at its first update), and its generation, which every
  // binding three updates over it would take.
  const generation = textures.updateTexture(to);
  const listed: Set<Any> | undefined = textures.get(to).bindGroups;
  for (const group of groups) {
    let moved = 0;
    // Emptied by a resize and not mended yet (the file's head): three's maker throws on it.
    let emptied = false;
    for (const b of group.bindings) if (b.isSampler === true && b.texture === null) emptied = true;
    for (const b of group.bindings) {
      if (b.isSampler !== true || b.texture !== from) continue;
      // Three's setter forgets the binding's generation and version with the texture.
      b.texture = to;
      moved++;
      if (emptied) continue;
      if (b.isSampledTexture === true) b.generation = generation;
      else b.samplerKey = textures.updateSampler(b);
      b.version = to.version;
    }
    if (moved === 0) continue;
    if (listed) listed.add(group);
    out.bindings += moved;
    if (emptied) {
      out.left++;
      continue;
    }
    backend.updateBindings(group, null, '', 0);
    out.groups++;
  }
  return out;
}

/** How many nodes `HeldNodes` takes between two sweeps of the refs whose nodes are gone. */
export const HELD_SWEEP_EVERY = 256;

/**
 * Nodes made over a texture that may be made again (`airTables.ts`' haze volume), held weakly: `setAll` hands every one still
 * alive the new texture, and holding one here never keeps it alive. Such a node is made at every graph build that reads the
 * texture (the haze volume's at every program built with the scene's fog, again whenever a world streams new materials in),
 * so the refs whose nodes are gone are dropped at every `HELD_SWEEP_EVERY`th node taken as well as at `setAll`: the set holds
 * the nodes alive at its last sweep and those taken since, never a ref for every build of a session. Both are a graph build's
 * or a dial's work, never a frame's (reading a `WeakRef` allocates, `docs/lessons/webgpu.md`).
 */
export class HeldNodes {
  private readonly refs = new Set<WeakRef<Any>>();
  private taken = 0;

  /** `node` held weakly; answers it. */
  keep<N>(node: N): N {
    this.taken++;
    if (this.taken % HELD_SWEEP_EVERY === 0) this.sweep();
    this.refs.add(new WeakRef(node as Any));
    return node;
  }

  /** Every node still alive handed `value` as its texture (three's texture nodes read their `value`); answers how many. */
  setAll(value: Any): number {
    let n = 0;
    for (const ref of this.refs) {
      const node = ref.deref();
      if (node === undefined) this.refs.delete(ref);
      else {
        node.value = value;
        n++;
      }
    }
    return n;
  }

  /** The refs held now, the nodes of some perhaps gone since the last sweep (the test's and the console's). */
  get size(): number {
    return this.refs.size;
  }

  private sweep(): void {
    for (const ref of this.refs) if (ref.deref() === undefined) this.refs.delete(ref);
  }
}
