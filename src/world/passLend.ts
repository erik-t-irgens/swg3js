// A pass's layer lent to the objects a compile lists for that pass.
//
// The passes an object is made ready for (`World.passesOf`) are not always the ones its layers show it to as it stands: a
// door to the outside is on the world's layer and takes the rooms' only while its building's rooms are drawn, a room's
// furniture is on whichever of its two layers its switch last left it on, and what first person hides of the player is on
// the shadows' alone. The compile points the camera at the pass's layers and three's walk skips what the camera does not
// see, so such an object, lent nothing, is listed for nothing in the pass it lacks, and its first draw there builds the
// program inside the frame (160 ms for a door). Pure but for three's types; node loads it.
import type * as THREE from 'three';

/** An object lent a layer, and the mask it gets back. */
interface Lent {
  o: THREE.Object3D;
  mask: number;
}

/**
 * `fn` run with every object of `objects` that `camera` does not see lent `layer`, and each one's own mask put back after,
 * whatever `fn` does. `objects` are those the pass of that layer draws; one the camera sees already is left as it is.
 */
export function lendLayer<T>(objects: readonly THREE.Object3D[], camera: THREE.Camera, layer: number, fn: () => T): T {
  let lent: Lent[] | null = null;
  for (const o of objects) {
    if (o.layers.test(camera.layers)) continue;
    (lent ??= []).push({ o, mask: o.layers.mask });
    o.layers.enable(layer);
  }
  try {
    return fn();
  } finally {
    if (lent) for (const l of lent) l.o.layers.mask = l.mask;
  }
}
