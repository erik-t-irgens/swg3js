// One shadow a body: the pieces a person or a creature is made of (the body, the head, the hands, every garment) poured into one shape,
// which is drawn into the shadow maps in their place.
//
// A dressed person is some ten pieces over one skeleton, and a shadow map shows nothing of what tells them apart: no colour, no picture, no
// light, only where the outside is. So a look carries one more mesh beside its pieces, its shade: every place of every piece on the same
// skeleton, and nothing else. It stands on the layer that is drawn into shadow maps and in no view (`FX_LAYERS.shadowOnly`), it is cloned with the
// look and moves with its bones, and a body costs one draw a map where it cost ten.
//
// What it is made of is what would have been drawn: a piece's triangles as its look cut them (what lies under clothes is gone), its places
// with the look's sliders worked in and its bind matrix with them, so the map is the same to the last bit but for that arithmetic. A piece that
// throws its shadow some other way stays out and casts for itself: cut out (hair, feathers), blended, seen from both sides, with parts of its
// own material, or on another skeleton.
//
// Whose turn it is to cast is told in one place (`castBody`) and asked in one (`standsAside`), so a piece and the shade are never both in a
// map and never neither. `BODY_SHADE.on` false draws every piece again, live, for comparing the two.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, no enum, no namespace, no constructor
// parameter properties.
import * as THREE from 'three';
import { FX_LAYERS } from '../../core/fxRegistry.ts';
import { castsShadow } from '../surfaces.ts';

export const BODY_SHADE = { on: true };

/** Every shade's material, the session's one and never let go of. No view draws it: what the maps read off it is that it is whole and seen from one side. */
export const SHADE_MATERIAL = new THREE.MeshBasicMaterial({ name: 'shade' });
// (Lit by nothing, so it is kept out of the sun's cascades as a hologram's is: `World.adoptMaterials`.)
SHADE_MATERIAL.userData.unlit = true;

/** What a mesh says of itself in `userData.shade`, which a clone of its look carries on: a piece in the shade, or the shade. */
const PIECE = 'piece';
const WHOLE = 'whole';

/** Whether a mesh leaves its shadow to another just now: a piece to the shade it is in, or the shade to its pieces while they are drawn each. */
export function standsAside(o: THREE.Object3D): boolean {
  const s = o.userData.shade;
  return s !== undefined && (s === PIECE) === BODY_SHADE.on;
}

/** Whether a mesh is a look's shade. */
export function isShade(o: THREE.Object3D): boolean {
  return o.userData.shade === WHOLE;
}

/** Told to cast or not: every piece of a body, and its shade where it has one. */
export function castBody(meshes: readonly THREE.Mesh[], shade: THREE.Mesh | null, cast: boolean): void {
  for (let i = 0; i < meshes.length; i++) meshes[i].castShadow = cast && !standsAside(meshes[i]);
  if (shade !== null) shade.castShadow = cast && !standsAside(shade);
}

/** Whether a piece's shadow is its whole outside, seen from one side, and nothing else. */
function pours(m: THREE.SkinnedMesh): boolean {
  const s = m.material as THREE.MeshStandardMaterial | THREE.Material[];
  if (!m.isSkinnedMesh || !m.skeleton || !m.visible || m.customDepthMaterial || Array.isArray(s)) return false;
  if (!s.visible || s.side !== THREE.FrontSide || s.shadowSide !== null || s.alphaTest > 0 || s.alphaToCoverage || s.transparent || !s.depthWrite || !castsShadow(s)) return false;
  if (s.displacementMap || (s.clippingPlanes && s.clippingPlanes.length > 0) || m.bindMode !== THREE.AttachedBindMode || m.bindMatrix.determinant() <= 0) return false;
  const { position, skinIndex, skinWeight } = m.geometry.attributes;
  return !!position && position.itemSize === 3 && skinIndex?.itemSize === 4 && skinWeight?.itemSize === 4;
}

/** The part of a geometry that is drawn, in places of its index (or of its vertices). */
function drawn(g: THREE.BufferGeometry): { from: number; to: number } {
  const all = g.index !== null ? g.index.count : g.attributes.position.count;
  const from = Math.max(0, g.drawRange.start);
  return { from, to: Math.max(from, Math.min(all, from + g.drawRange.count)) };
}

/**
 * The shade of a look poured from its pieces and hung beside them, the pieces marked as in it; null where fewer than two could go in. Made once
 * a look, as it is loaded: after its sliders, its colours and what its clothes hide are settled, and before anything clones or prepares it.
 */
export function pourShade(scene: THREE.Object3D): THREE.SkinnedMesh | null {
  const on = new Map<THREE.Skeleton, THREE.SkinnedMesh[]>();
  let pieces: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!pours(m)) return;
    const { from, to } = drawn(m.geometry);
    if (to - from < 3) return;
    let set = on.get(m.skeleton);
    if (!set) on.set(m.skeleton, (set = []));
    set.push(m);
    if (set.length > pieces.length) pieces = set;
  });
  if (pieces.length < 2) return null;
  let places = 0;
  let corners = 0;
  for (const m of pieces) {
    const { from, to } = drawn(m.geometry);
    places += m.geometry.attributes.position.count;
    corners += to - from;
  }
  const position = new Float32Array(places * 3);
  // (Joints as fractions, as every body's are, `skinnedLoad.ts`: one layout, one program.)
  const joints = new Float32Array(places * 4);
  const weights = new Float32Array(places * 4);
  const index = places > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  const v = new THREE.Vector3();
  const add = new THREE.Vector3();
  let n = 0;
  let c = 0;
  for (const m of pieces) {
    const g = m.geometry;
    const { position: at, skinIndex, skinWeight } = g.attributes;
    const morphs = g.morphAttributes.position;
    const sway = m.morphTargetInfluences;
    const { from, to } = drawn(g);
    // Only what a triangle uses: what lies under clothes has places and no triangles.
    const now = new Int32Array(at.count).fill(-1);
    for (let i = from; i < to; i++) {
      const was = g.index !== null ? g.index.getX(i) : i;
      if (now[was] < 0) {
        v.fromBufferAttribute(at, was);
        if (morphs && sway) {
          add.set(0, 0, 0);
          let left = 1;
          for (let k = 0; k < morphs.length; k++) {
            const share = sway[k];
            if (!share) continue;
            left -= share;
            add.x += morphs[k].getX(was) * share;
            add.y += morphs[k].getY(was) * share;
            add.z += morphs[k].getZ(was) * share;
          }
          if (!g.morphTargetsRelative) v.multiplyScalar(left);
          v.add(add);
        }
        v.applyMatrix4(m.bindMatrix);
        position[n * 3] = v.x;
        position[n * 3 + 1] = v.y;
        position[n * 3 + 2] = v.z;
        for (let k = 0; k < 4; k++) {
          joints[n * 4 + k] = skinIndex.getComponent(was, k);
          weights[n * 4 + k] = skinWeight.getComponent(was, k);
        }
        now[was] = n++;
      }
      index[c++] = now[was];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.name = 'shade';
  geometry.setAttribute('position', new THREE.BufferAttribute(position.slice(0, n * 3), 3));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(joints.slice(0, n * 4), 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights.slice(0, n * 4), 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  const shade = new THREE.SkinnedMesh(geometry, SHADE_MATERIAL);
  shade.name = 'shade';
  shade.bind(pieces[0].skeleton, new THREE.Matrix4());
  shade.layers.set(FX_LAYERS.shadowOnly);
  shade.frustumCulled = false;
  shade.userData.shade = WHOLE;
  for (const m of pieces) m.userData.shade = PIECE;
  castBody(pieces, shade, true);
  scene.add(shade);
  return shade;
}

/** A look's shade taken out again and its pieces told so: for a copy of it that throws no shadow (a hologram). */
export function dropShade(scene: THREE.Object3D): void {
  let shade: THREE.Object3D | null = null;
  scene.traverse((o) => {
    if (isShade(o)) shade = o;
    delete o.userData.shade;
  });
  (shade as THREE.Object3D | null)?.removeFromParent();
}
