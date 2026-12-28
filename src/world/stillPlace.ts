// Things stood once and never moved, which the scene's matrix walk need not ask where they stand.
//
// Three's walk works every object's own matrix out of its place, turn and scale, and its world matrix out of its parent's,
// every frame, whether anything moved or not: about 34 billionths of a second a thing, and a town stands some 2,500 things that
// never move. A placed object's copies stand in the matrices of an instanced mesh, which itself lies at the scene's origin
// for as long as it lives; a building's room is stood at the building's matrix when it is built. Neither has anything to
// work out again.
//
// What moves a placed thing by hand never moves one of these meshes: the world editor writes a copy's own matrix inside the
// instanced mesh (`hideInPlace`, `showInPlace`), moves copies of its own (`editorCopies`, `PlaceGhost`), or takes the thing
// away and stands it again on meshes made afresh. `stillPlace.test.ts` holds every file that could reach one of them to that.
//
// Node runs this for the tests: value imports carry `.ts`, no constructor parameter properties.
import * as THREE from 'three';

/**
 * An object that stands where its matrices say and never moves: three's walk leaves both as they are. For one at the scene's
 * origin that is the identity it was made with; one stood elsewhere has its `matrix` and `matrixWorld` written first. An
 * object marked so and moved afterwards would stay where it is drawn: whatever moves is never marked.
 */
export function standStill(o: THREE.Object3D): void {
  o.matrixAutoUpdate = false;
  o.matrixWorldAutoUpdate = false;
}

/** A root at the scene's origin whose every descendant stands still (`standStill`): the walk stops at it. */
export class StillRoot extends THREE.Group {
  constructor() {
    super();
    standStill(this);
  }

  override updateMatrixWorld(): void {
    // Nothing under it has anything to work out.
  }
}
