// What is hurt on a craft, and where on it: for its model of light, which glows there.
//
// A fight and an engine set keep their parts by name alone. Where each is on the model is worked out once a craft, out of the model
// itself: a part that hangs on the hull is where it hangs; the engines of a pod are what stands in front of its cockpit, left and
// right, each in three by height, as their own words have it (top, middle, bottom); a bike's engine is its rear half, in three the
// same way; and what has no model of its own -- a reactor, a capacitor, a shield -- is the hull's middle.
//
// Each place is a box in the craft's own frame, soft at its edges, with how badly it is hurt: twelve at the most, in kept arrays the
// projector hands to the card as they are.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts`, no parameter properties.
import * as THREE from 'three';

export const PLACES_MOST = 12;

/** What is read of a part: its slot by name, and how much of it is left. */
export interface HurtPart {
  readonly slot: string;
  readonly hp: number;
  readonly max: number;
  readonly down: boolean;
}

/** And of a craft: its model, its hull's box, and its engines' nozzles. */
export interface HurtCraft {
  readonly group: THREE.Object3D;
  readonly spec: { readonly bounds: { readonly min: readonly number[]; readonly max: readonly number[] } };
  readonly engines: readonly { readonly object: THREE.Object3D }[];
}

const inv = new THREE.Matrix4();
const m4 = new THREE.Matrix4();
const v3 = new THREE.Vector3();
const box = new THREE.Box3();
const some = new THREE.Box3();

/** Whether a mesh has a surface to measure. */
function surface(o: THREE.Object3D): o is THREE.Mesh {
  const m = o as THREE.Mesh;
  return !!m.isMesh && !!m.geometry?.attributes?.position && !(m as THREE.Mesh & { isInstancedMesh?: boolean }).isInstancedMesh;
}

/** Points of the model as it stands now, some two thousand of them at the most, each in the craft's own frame: of what is solid and shows, and not of its flames and glows. */
function points(root: THREE.Object3D, visit: (p: THREE.Vector3) => void): void {
  const meshes: THREE.Mesh[] = [];
  let all = 0;
  const take = (o: THREE.Object3D): void => {
    if (!o.visible && o !== root) return;
    if (surface(o)) {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m && !m.transparent && m.visible !== false) {
        meshes.push(o);
        all += o.geometry.attributes.position.count;
      }
    }
    for (const c of o.children) take(c);
  };
  take(root);
  const step = Math.max(1, Math.floor(all / 2000));
  for (const m of meshes) {
    m4.multiplyMatrices(inv, m.matrixWorld);
    for (let i = 0; i < m.geometry.attributes.position.count; i += step) visit(m.getVertexPosition(i, v3).applyMatrix4(m4));
  }
}

/** The box round one hung part, in the craft's frame; empty where there is nothing of it to see. */
function boxOf(node: THREE.Object3D, out: THREE.Box3): THREE.Box3 {
  out.makeEmpty();
  node.traverse((o) => {
    if (!surface(o)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    out.union(some.copy(o.geometry.boundingBox!).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)));
  });
  return out;
}

/** The nodes that are fitted parts, by the slot each fills. */
function bySlot(root: THREE.Object3D): Map<string, THREE.Object3D> {
  const out = new Map<string, THREE.Object3D>();
  root.traverse((o) => {
    const u = o.userData as { slot?: unknown; fitSlots?: unknown };
    for (const s of [u.slot, ...(Array.isArray(u.fitSlots) ? u.fitSlots : [])]) if (typeof s === 'string' && !out.has(s)) out.set(s, o);
  });
  return out;
}

export class HurtPlaces {
  /** How many places there are, the middle of each with how badly it is hurt (0 to 1) after it, and its half sizes. */
  n = 0;
  readonly at = new Float32Array(PLACES_MOST * 4);
  readonly half = new Float32Array(PLACES_MOST * 3);
  private of: object | null = null;
  private parts: readonly HurtPart[] | null = null;
  private many = -1;

  /** A craft and its parts as they are now: their places looked for when it is another craft or other parts, and how badly each is hurt written over. */
  read(craft: HurtCraft | null, parts: readonly HurtPart[] | null): this {
    if (!craft || !parts) {
      this.n = 0;
      return this;
    }
    if (this.of !== craft || this.parts !== parts || this.many !== parts.length) {
      this.of = craft;
      this.parts = parts;
      this.many = parts.length;
      this.find(craft, parts);
    }
    for (let i = 0; i < this.n; i++) {
      const p = parts[i];
      // (Written and written over, as the record's own numbers are.)
      let hurt = 1;
      if (!p.down) hurt = 1 - p.hp / Math.max(1e-6, p.max);
      this.at[i * 4 + 3] = hurt < 0.06 ? 0 : hurt > 1 ? 1 : hurt;
    }
    return this;
  }

  private put(i: number, b: THREE.Box3): void {
    const { at, half } = this;
    for (let k = 0; k < 3; k++) {
      const lo = b.min.getComponent(k);
      const hi = b.max.getComponent(k);
      at[i * 4 + k] = (lo + hi) / 2;
      // (Never a sheet: what is as thin as a plate would be missed by the points on either side of it.)
      half[i * 3 + k] = Math.max(0.12, (hi - lo) / 2);
    }
  }

  private find(craft: HurtCraft, parts: readonly HurtPart[]): void {
    this.n = Math.min(PLACES_MOST, parts.length);
    craft.group.updateMatrixWorld(true);
    inv.copy(craft.group.matrixWorld).invert();
    const b = craft.spec.bounds;
    const middle = new THREE.Box3(new THREE.Vector3(b.min[0], b.min[1], b.min[2]), new THREE.Vector3(b.max[0], b.max[1], b.max[2]));
    const size = middle.getSize(new THREE.Vector3());
    const centre = middle.getCenter(new THREE.Vector3());
    middle.setFromCenterAndSize(centre, size.clone().multiplyScalar(0.34));
    const slots = bySlot(craft.group);
    // Where the engines blow from: a pod's are all before its cockpit, a bike's at its rear.
    let rear = Infinity;
    const blow = new THREE.Box3();
    for (const e of craft.engines) {
      v3.setFromMatrixPosition(e.object.matrixWorld).applyMatrix4(inv);
      rear = Math.min(rear, v3.z);
      blow.expandByPoint(v3);
    }
    if (!blow.isEmpty()) blow.expandByScalar(Math.max(0.4, size.length() * 0.05));
    const sides = [new THREE.Box3(), new THREE.Box3()];
    if (parts.some((p) => p.slot.startsWith('race_'))) {
      const pod = parts.some((p) => p.slot.startsWith('race_right'));
      const from = Number.isFinite(rear) ? rear - 0.4 : pod ? centre.z : b.min[2] ?? -Infinity;
      const to = pod ? Infinity : from + size.z * 0.5;
      points(craft.group, (p) => {
        if (p.z >= from && p.z <= to) sides[pod && p.x < 0 ? 1 : 0].expandByPoint(p);
      });
    }
    for (let i = 0; i < this.n; i++) {
      const slot = parts[i].slot;
      const race = /^race_(left|right|engine)_([0-2])$/.exec(slot);
      if (race) {
        const side = sides[race[1] === 'right' ? 1 : 0];
        if (!side.isEmpty()) {
          const k = Number(race[2]);
          const tall = (side.max.y - side.min.y) / 3;
          box.copy(side);
          box.max.y = side.max.y - tall * k;
          box.min.y = box.max.y - tall;
          this.put(i, box);
          continue;
        }
      }
      const node = slots.get(slot);
      if (node && !boxOf(node, box).isEmpty()) this.put(i, box);
      else if (/^(engine|booster)/.test(slot) && !blow.isEmpty()) this.put(i, blow);
      else this.put(i, middle);
    }
  }
}
