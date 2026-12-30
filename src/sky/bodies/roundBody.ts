// A world seen from orbit is round. The bought pack's sphere, which a look is drawn on where the owner's imported folder is at hand
// (the viewer's page, the game on the dev server), is an artist's: its points stand from 0.981 to 1 of its radius and its faces as low
// as 0.978, while the look's air begins at 1. In a ground's sky that is a dot's part; for a world that fills the view the ground's
// edge stands off the air's by up to twenty dots, and the stars, the sun and the zone's gas are seen between the two. So in a zone in
// true orbit a look's body is that same mesh cut finer with every point pushed out to its radius (`cutShell`, the clouds' own cure):
// its picture lands where it did, being laid by each point's way from the middle or by the mesh's own spread. Everywhere else, and
// wherever the mesh is not at hand (a build: our own sphere, round already), a look keeps the mesh it was built on.
import { cutShell } from '../look/build.js';

/** Each triangle cut into this many squared: about 2 degrees a face, as our own sphere has (192 by 96). */
const CUTS = 3;

interface MeshLike {
  isMesh?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  geometry: any;
}

/** The round mesh of each coarse one, and the coarse one of each round one: made once, shared by every look. */
const ROUND = new WeakMap<object, object>();
const COARSE = new WeakMap<object, object>();

/**
 * A built look's body drawn round (`on`), or on the mesh it was built on. Asked again with the same answer it does nothing. Only the
 * bought sphere is changed (`frameOf` marks what it read with `depth`; a sphere of ours is `made`): a dome faces the eye and is no
 * ball, and a shaped body's outline is its shape.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function roundBody(built: any, on: boolean): void {
  if ((built.round === true) === on) return;
  built.round = on;
  if (built.look?.kind !== 'sphere') return;
  built.root.traverse((o: MeshLike) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    if (!on) {
      o.geometry = COARSE.get(g) ?? g;
      return;
    }
    if (g.userData.depth !== 1 || g.userData.made) return;
    let round = ROUND.get(g);
    if (!round) {
      round = cutShell(g, CUTS, 1) as object;
      ROUND.set(g, round);
      COARSE.set(round, g);
    }
    o.geometry = round;
  });
}

/** The steps a body's line of air goes out in: finer than the eye tells, and a number is written only when a step is crossed. */
const AIR_STEPS = 256;

/**
 * A built look's line of air (the air's shell, a painted rim) by how much of the body's face the bodies before its sun leave lit
 * (`faces[row]`, `ZoneFrame`'s; none, all of it). A look's ground and clouds take that shadow at every dot, its line of air does not:
 * on a moon a few degrees wide that is a hair, and round a world that fills the view it is a white ring about a black disc, by night.
 * So the line dims as a whole, by numbers its programs read already. The row is handed with its table, a number across a call being a
 * number made.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function airLit(built: any, faces: ArrayLike<number> | null | undefined, row: number): void {
  let left = 1;
  if (faces && row >= 0) left = Math.round(faces[row] * AIR_STEPS) / AIR_STEPS;
  const shell = built.air?.shell;
  if (shell && shell.material.opacity !== left) shell.material.opacity = left;
  const layer = built.look?.layers?.atmosphere;
  const dial = built.U?.atmosphere?.opacity;
  if (!layer?.on || !dial) return;
  // (over its slider's own number, which the page may have moved since)
  const full = +layer.opacity;
  const want = left === 1 ? full : full * left;
  if (dial.value !== want) dial.value = want;
}
