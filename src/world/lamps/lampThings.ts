// What stands in a lamp's light, told as two whole numbers: a sum over every thing the lamp's shadow map would be drawn with, of what the
// drawing of that thing hangs on (which mesh, where it stands, its bones, its copies). The same sum, the same map, to the bit.
//
// It is one walk of the scene, by the very rule three collects a map's draws by (shown, on a layer the pass sees, casting), made as the pass
// that lights with the lamps is about to be drawn, so nothing three would draw can be missed: a person, a door, a glass put down, something
// hung on a hook.
//
// Where somebody breathes in a lamp's light the answer is always that something moved, so the walk is not made to learn it: a few of the
// bodies the last walk met in each lamp's light are asked first (`stirs`), the price of their bones alone. Only where all of them stand
// still is the scene walked.
//
// What reaches a lamp is taken wide, so that nothing in its light is left out: a mesh by its own bounds, a body by its bones and the flesh
// round them, a spot's cone by its map's corners. What stands beyond moves no map.
//
// A frame makes nothing: every number stays in here or in a typed array, and none is handed to a call (a whole number of thirty-two bits is
// one made in Chrome as a fraction is). Rule for this file (node runs it with type stripping): every value import with its `.ts` extension,
// no enum, no namespace, no constructor parameter properties.
import * as THREE from 'three';

/** A lamp that casts, as three has it. */
export type CastingLamp = THREE.PointLight | THREE.SpotLight;

/** Metres of flesh round a body's bones at the least, and the share of its bounds' radius where it is larger than a person. */
const FLESH_M = 0.6;
const FLESH_SHARE = 0.4;

/** Numbers a lamp in `lamp`: where it stands, how far it shines, a spot's way, and the cosine and the sine of its map's half angle at the corners (both nought for a lamp all round). */
const LAMP = 9;
/** Bodies kept a lamp to be asked before the scene is. */
const ASKED = 4;

/** A number as its two words: written as a fraction or as whole ones, read as whole ones. */
const doubles = new Float64Array(1);
const words = new Int32Array(doubles.buffer);

/** A mesh as this reads it: three's own fields, whichever kind it is. */
interface Thing extends THREE.Object3D {
  isMesh?: boolean;
  isLine?: boolean;
  isPoints?: boolean;
  isSkinnedMesh?: boolean;
  isInstancedMesh?: boolean;
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  boundingSphere?: THREE.Sphere | null;
  computeBoundingSphere?: () => void;
  skeleton: THREE.Skeleton;
  instanceMatrix: THREE.InstancedBufferAttribute & { id?: number };
  count: number;
  morphTargetInfluences?: number[];
}

export class LampThings {
  /** Two numbers a lamp: what its map would show. */
  readonly sums: Int32Array;
  /** Two numbers a lamp: the lamp itself, where it stands, which way and how far it shines. */
  readonly own: Int32Array;
  /** Things that cast met in the last look, and those of them in some lamp's light, for the console. */
  met = 0;
  reached = 0;
  private readonly places: number;
  private n = 0;
  private mask = 0;
  private readonly lamp: Float64Array;
  /** Whether what is being looked at reaches each lamp, and its two numbers as they are mixed. */
  private readonly hit: Uint8Array;
  private readonly h = new Int32Array(2);
  /** The bones looked at last, which the parts of one body share: their two numbers, and how far outside each lamp's light the nearest of them stands, metres (under nought in it). */
  private bones: THREE.Skeleton | null = null;
  private readonly boneH = new Int32Array(2);
  private readonly boneNear: Float64Array;
  /** The bodies kept of each lamp, how many of them there are, and the two numbers of each one's bones as they were last looked at. */
  private readonly body: (Thing | null)[];
  private readonly bodies: Uint8Array;
  private readonly bodyH: Int32Array;

  constructor(places: number) {
    this.places = places;
    this.sums = new Int32Array(places * 2);
    this.own = new Int32Array(places * 2);
    this.lamp = new Float64Array(places * LAMP);
    this.hit = new Uint8Array(places);
    this.boneNear = new Float64Array(places);
    this.body = new Array<Thing | null>(places * ASKED).fill(null);
    this.bodies = new Uint8Array(places);
    this.bodyH = new Int32Array(places * ASKED * 2);
  }

  /** The first `n` of `lamps` taken for a pass that sees the layers in `mask`: `own` is theirs after it. */
  take(mask: number, lamps: readonly CastingLamp[], n: number): void {
    this.n = Math.min(n, this.places);
    this.mask = mask;
    this.bones = null;
    for (let i = 0; i < this.n; i++) this.takeLamp(i, lamps[i]);
  }

  /** Whether one of the bodies kept of lamp `i`, still shown and still in its light, has moved since it was last looked at: false says nothing yet. */
  stirs(i: number): boolean {
    const { body, bodyH, boneH } = this;
    for (let k = i * ASKED, end = k + this.bodies[i]; k < end; k++) {
      const o = body[k]!;
      if (o.castShadow !== true || (o.layers.mask & this.mask) === 0) continue;
      let up: THREE.Object3D | null = o;
      while (up !== null && up.visible) up = up.parent;
      if (up !== null || !this.bodyReaches(o) || this.hit[i] === 0) continue;
      const moved = bodyH[k * 2] !== boneH[0] || bodyH[k * 2 + 1] !== boneH[1];
      bodyH[k * 2] = boneH[0];
      bodyH[k * 2 + 1] = boneH[1];
      if (moved) return true;
    }
    return false;
  }

  /** The scene walked for the lamps taken: `sums` are theirs after it. */
  look(scene: THREE.Object3D): void {
    this.met = 0;
    this.reached = 0;
    this.bones = null;
    this.sums.fill(0);
    this.release();
    this.walk(scene);
    this.bones = null;
  }

  /** No body kept any longer. */
  release(): void {
    for (let i = 0; i < this.places; i++) this.bodies[i] = 0;
    for (let k = 0; k < this.body.length; k++) this.body[k] = null;
  }

  /** A body met in a lamp's light kept of it, the first few of each, a body once whatever it wears. */
  private keep(o: Thing): void {
    const { body, bodies, bodyH, boneH, hit } = this;
    for (let i = 0; i < this.n; i++) {
      const kept = bodies[i];
      if (hit[i] === 0 || kept === ASKED) continue;
      const k = i * ASKED + kept;
      if (kept > 0 && body[k - 1]!.skeleton === o.skeleton) continue;
      body[k] = o;
      bodyH[k * 2] = boneH[0];
      bodyH[k * 2 + 1] = boneH[1];
      bodies[i] = kept + 1;
    }
  }

  private takeLamp(i: number, light: CastingLamp): void {
    const p = this.lamp;
    const o = i * LAMP;
    const m = light.matrixWorld.elements;
    const camera = light.shadow.camera as THREE.PerspectiveCamera;
    p.fill(0, o, o + LAMP);
    p[o] = m[12];
    p[o + 1] = m[13];
    p[o + 2] = m[14];
    p[o + 3] = light.distance > 0 ? light.distance : camera.far;
    const spot = light as THREE.SpotLight;
    if (spot.isSpotLight === true) {
      const t = spot.target.matrixWorld.elements;
      const x = t[12] - m[12];
      const y = t[13] - m[13];
      const z = t[14] - m[14];
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      const half = Math.atan(Math.SQRT2 * Math.tan(Math.min(spot.angle, 1.5)));
      p[o + 4] = x / l;
      p[o + 5] = y / l;
      p[o + 6] = z / l;
      p[o + 7] = Math.cos(half);
      p[o + 8] = Math.sin(half);
    }
    const h = this.h;
    h[0] = light.id;
    h[1] = light.id;
    for (let k = 0; k < LAMP; k++) {
      doubles[0] = p[o + k];
      this.mix();
    }
    doubles[0] = camera.near;
    this.mix();
    words[0] = light.shadow.mapSize.width;
    words[1] = light.shadow.mapSize.height;
    this.mix();
    this.own[i * 2] = h[0];
    this.own[i * 2 + 1] = h[1];
  }

  /** Three's own rule for what a pass collects (`Renderer._projectObject`): nothing under a thing not shown, and of the rest what stands on a layer the pass sees. */
  private walk(o: THREE.Object3D): void {
    if (o.visible === false) return;
    const t = o as Thing;
    if (o.castShadow === true && (o.layers.mask & this.mask) !== 0 && (t.isMesh === true || t.isLine === true || t.isPoints === true)) this.meet(t);
    const c = o.children;
    for (let i = 0; i < c.length; i++) this.walk(c[i]);
  }

  private meet(o: Thing): void {
    this.met++;
    const material = o.material;
    const many = Array.isArray(material);
    if (!many && material.visible === false) return;
    const skinned = o.isSkinnedMesh === true && !!o.skeleton;
    if (!(skinned ? this.bodyReaches(o) : this.boundsReach(o))) return;
    this.reached++;
    const { h, hit, sums } = this;
    const g = o.geometry;
    h[0] = 0x2545f491;
    h[1] = 0x6c62272e;
    words[0] = o.id;
    words[1] = g.id;
    this.mix();
    words[0] = g.drawRange.start;
    words[1] = g.drawRange.count < 0x7fffffff ? g.drawRange.count : -1;
    this.mix();
    const at = g.attributes.position as (THREE.BufferAttribute & { data?: { version: number } }) | undefined;
    words[0] = at === undefined ? -1 : at.data !== undefined ? at.data.version : at.version;
    words[1] = many ? material.length : 1;
    this.mix();
    for (let i = 0; i < (many ? material.length : 1); i++) {
      const s = many ? material[i] : material;
      words[0] = s.id;
      words[1] = s.visible ? s.version : -1;
      this.mix();
    }
    const m = o.matrixWorld.elements;
    for (let k = 0; k < 16; k++) {
      doubles[0] = m[k];
      this.mix();
    }
    if (skinned) {
      words[0] = this.boneH[0];
      words[1] = this.boneH[1];
      this.mix();
      this.keep(o);
    }
    if (o.isInstancedMesh === true) {
      const a = o.instanceMatrix;
      words[0] = o.count;
      words[1] = a.version;
      this.mix();
      words[0] = a.id ?? 0;
      words[1] = 0;
      this.mix();
    }
    const morph = o.morphTargetInfluences;
    if (morph !== undefined) {
      for (let i = 0; i < morph.length; i++) {
        doubles[0] = morph[i];
        this.mix();
      }
    }
    // A sum, so that the order things stand in under the scene says nothing.
    for (let i = 0; i < this.n; i++) {
      if (hit[i] === 0) continue;
      sums[i * 2] += h[0];
      sums[i * 2 + 1] += h[1];
    }
  }

  /** The two words that stand in `words` mixed into the two numbers in `h`. */
  private mix(): void {
    const h = this.h;
    let a = h[0];
    let b = h[1];
    a = Math.imul(a ^ words[0], 0x9e3779b1);
    a ^= a >>> 15;
    b = Math.imul(b ^ words[1], 0x85ebca6b);
    b ^= b >>> 13;
    a = Math.imul(a + b, 0xc2b2ae35);
    b = Math.imul(b ^ (a >>> 16), 0x27d4eb2f);
    h[0] = a ^ (a >>> 14);
    h[1] = b ^ (b >>> 15);
  }

  /** Which lamps a mesh's own bounds reach, as three tests them against a camera. One never culled reaches every lamp. */
  private boundsReach(o: Thing): boolean {
    const { hit, lamp: p, n } = this;
    if (o.frustumCulled === false) {
      hit.fill(1, 0, n);
      return true;
    }
    if (o.boundingSphere === null) o.computeBoundingSphere!();
    else if (o.boundingSphere === undefined && o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere();
    const s = o.boundingSphere ?? o.geometry.boundingSphere!;
    const c = s.center;
    const m = o.matrixWorld.elements;
    const cx = m[0] * c.x + m[4] * c.y + m[8] * c.z + m[12];
    const cy = m[1] * c.x + m[5] * c.y + m[9] * c.z + m[13];
    const cz = m[2] * c.x + m[6] * c.y + m[10] * c.z + m[14];
    const r = s.radius * Math.sqrt(Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6], m[8] * m[8] + m[9] * m[9] + m[10] * m[10]));
    let any = false;
    for (let i = 0; i < n; i++) {
      const q = i * LAMP;
      const x = cx - p[q];
      const y = cy - p[q + 1];
      const z = cz - p[q + 2];
      const d2 = x * x + y * y + z * z;
      const far = p[q + 3] + r;
      let reaches = d2 <= far * far;
      if (reaches && p[q + 8] !== 0 && d2 > r * r) {
        // How far its middle stands outside the cone, metres.
        const along = x * p[q + 4] + y * p[q + 5] + z * p[q + 6];
        reaches = Math.sqrt(Math.max(0, d2 - along * along)) * p[q + 7] - along * p[q + 8] <= r;
      }
      hit[i] = reaches ? 1 : 0;
      any = any || reaches;
    }
    return any;
  }

  /** Which lamps a body reaches, by the bone of it that is nearest each; the two numbers of all its bones are mixed on the way. The parts of one body share the walk of them. */
  private bodyReaches(o: Thing): boolean {
    const { hit, lamp: p, boneNear: near, n } = this;
    if (this.bones !== o.skeleton) {
      this.bones = o.skeleton;
      const h = this.h;
      h[0] = 0x51ed270b;
      h[1] = 0x4cf5ad43;
      near.fill(Infinity);
      const bones = o.skeleton.bones;
      for (let j = 0; j < bones.length; j++) {
        const m = bones[j].matrixWorld.elements;
        for (let k = 0; k < 16; k++) {
          doubles[0] = m[k];
          this.mix();
        }
        for (let i = 0; i < n; i++) {
          const q = i * LAMP;
          const x = m[12] - p[q];
          const y = m[13] - p[q + 1];
          const z = m[14] - p[q + 2];
          const d2 = x * x + y * y + z * z;
          let out = Math.sqrt(d2) - p[q + 3];
          if (p[q + 8] !== 0) {
            const along = x * p[q + 4] + y * p[q + 5] + z * p[q + 6];
            out = Math.max(out, Math.sqrt(Math.max(0, d2 - along * along)) * p[q + 7] - along * p[q + 8]);
          }
          if (out < near[i]) near[i] = out;
        }
      }
      this.boneH[0] = h[0];
      this.boneH[1] = h[1];
    }
    const g = o.geometry;
    if (g.boundingSphere === null) g.computeBoundingSphere();
    const m = o.matrixWorld.elements;
    const flesh = Math.max(FLESH_M, FLESH_SHARE * g.boundingSphere!.radius * Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]));
    let any = false;
    for (let i = 0; i < n; i++) {
      const reaches = near[i] <= flesh;
      hit[i] = reaches ? 1 : 0;
      any = any || reaches;
    }
    return any;
  }
}
