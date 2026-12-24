// Textures three binds, made again in play with nothing left drawing with an old one. Either another texture takes the old one's
// place (the haze volume, `airTables.ts`), or the same one is made again at another size (the sun's shadow maps, `sun.ts`).
//
// Three destroys a disposed texture at once and empties the bindings that held it, counting on each thing to be refreshed in full
// at its next draw (`Textures._destroyTexture`, `NodeMaterialObserver.needsRefresh`). Not everything is: a texture read by the
// scene's fog node is not watched, and of a shadow map only the size is, so a thing out of the picture for one size comes back to
// the number it last saw. It then draws with a destroyed texture, and the card refuses the whole frame.
//
// So three's own list of the bind groups that hold an old texture is taken before it goes, and each group is made again once over
// the new one, drawn now or not. A group with another binding empty (a page resize empties them) takes the new texture and is left
// for three's next full refresh: three's maker throws on an empty binding and spoils every group made after it.
//
// Reaches three's private records, held to their text by `swapTexture.test.ts`. Where one is missing the new textures are still
// made, no group is touched and the answer is null. No three's build here and no DOM, so node runs it.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What the last rebinding did, for the console: the groups made again, the bindings moved to a new texture, and the groups left for three to make. */
export interface RebindWords {
  groups: number;
  bindings: number;
  left: number;
}

/**
 * The textures `old` made again by `make`, which answers the new ones in the same order (the same textures, where it makes them
 * again where they stand), and every bind group `renderer` lists as holding an old one made again over its new one: answers how
 * many groups and bindings moved, or null where the renderer lacks the records and makers this reaches. Where another texture
 * takes an old one's place, call it with every node that read the old one already reading the new one, and dispose the old one
 * after it. Not a frame's work: a setting or a dial moved.
 */
export function rebindTextures(renderer: Any, old: readonly Any[], make: () => readonly Any[]): RebindWords | null {
  const textures = renderer ? renderer._textures : null;
  const backend = renderer ? renderer.backend : null;
  const reached = !!textures && typeof textures.has === 'function' && typeof textures.get === 'function' && typeof textures.updateTexture === 'function' && typeof textures.updateSampler === 'function' && !!backend && typeof backend.updateBindings === 'function';
  // Each group that holds an old texture, with its bindings that do and which one each holds.
  const held = new Map<Any, { b: Any; k: number }[]>();
  if (reached) {
    for (let k = 0; k < old.length; k++) {
      if (!textures.has(old[k])) continue;
      for (const group of textures.get(old[k]).bindGroups ?? []) {
        for (const b of group.bindings) {
          if (b.isSampler !== true || b.texture !== old[k]) continue;
          const holds = held.get(group);
          if (holds) holds.push({ b, k });
          else held.set(group, [{ b, k }]);
        }
      }
    }
  }
  const made = make();
  if (!reached) return null;
  const out: RebindWords = { groups: 0, bindings: 0, left: 0 };
  if (held.size === 0) return out;
  // The new textures made on the card now (three makes a storage texture and a render target's at its first update), and their
  // generations, which every binding three updates over them would take.
  const generations = made.map((t) => textures.updateTexture(t));
  for (const [group, holds] of held) {
    for (const { b, k } of holds) {
      // Three's setter forgets the binding's generation and version with the texture.
      b.texture = made[k];
      textures.get(made[k]).bindGroups.add(group);
    }
    out.bindings += holds.length;
    // Emptied by a resize and not mended yet (the file's head): three's maker throws on it.
    if (group.bindings.some((b: Any) => b.isSampler === true && b.texture === null)) {
      out.left++;
      continue;
    }
    for (const { b, k } of holds) {
      if (b.isSampledTexture === true) b.generation = generations[k];
      else b.samplerKey = textures.updateSampler(b);
      b.version = made[k].version;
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
