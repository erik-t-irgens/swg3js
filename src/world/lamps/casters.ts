// What throws a shadow in a lit house, and which windows of the lamps' sheet each thing stands in.
//
// Two halves. What stands: the house's own room pieces, its furniture and its doors, taken from the house itself, for between the passes every
// one of them is hidden, and a room nobody sees stops a lamp's light like any other. And what moves about: one walk of the scene by three's own
// rule (shown, on a layer the rooms' pass sees), so a glass in a hand, a rider, a guest on a stool or a thing put down needs no list of its own.
//
// What casts is what lets no light through, which is not quite what casts for the sun: the sun's rule keeps out people who are off the screen
// or in a room, furniture drawn with its rooms, doors between two rooms and small things, and in a room lit by lamps all of them count.
//
// Each thing in a lamp's light is told as two whole numbers standing for all that the drawing of it hangs on (which mesh, where it stands, its
// bones, its copies), and every window has the sum of those that stand in it. The same sum, the same window, to the bit.
//
// What reaches a window is taken wide, so nothing in it is left out: a mesh by its own bounds, a body by its bones and the flesh round them.
// Only what is smaller than two texels of a window where it stands is left out of it.
//
// A frame makes nothing: every number stays in here or in a typed array, and none is handed to a call (a whole number of thirty-two bits is
// one made in Chrome as a fraction is). Rule for this file (node runs it with type stripping): every value import with its `.ts` extension,
// no enum, no namespace, no constructor parameter properties.
import * as THREE from 'three';
import { standsAside } from '../mobiles/shade.ts';
import { isQuarantined } from '../portalVis.ts';
import { castsShadow } from '../surfaces.ts';
import { FACES, PLACE, type LampSheet } from './lampSheet.ts';

/** Metres of flesh round a body's bones at the least, and the share of its bounds' radius where it is larger than a person. */
const FLESH_M = 0.6;
const FLESH_SHARE = 0.4;
/** Bodies remembered between frames, so that one nobody posed is not looked over again. */
const BODIES = 1024;

/** A mesh as this reads it: three's own fields, whichever kind it is. */
export interface Thing extends THREE.Object3D {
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

/** A body's root that counts the walks of its bones (`BodyGroup`). */
interface CountsWalks {
  readonly marksPoses?: boolean;
  walks: number;
}

/** The lit house, as this reads it. */
export interface House {
  readonly interior: readonly THREE.Object3D[];
  readonly furniture?: readonly { readonly mesh: THREE.Object3D; readonly routed: boolean; readonly ready: boolean }[];
  readonly doors?: { readonly ready: boolean; readonly outer: readonly THREE.Object3D[]; readonly inner: readonly THREE.Object3D[] };
}

/** A number as its two words: written as a fraction or as whole ones, read as whole ones. */
const doubles = new Float64Array(1);
const words = new Int32Array(doubles.buffer);

/** Whether a material lets no light through: what the sun's rule says of it, and none that is drawn as light alone. */
export function lampSolid(m: THREE.Material | THREE.Material[]): boolean {
  return castsShadow(m) && (Array.isArray(m) ? m[0] : m)?.depthWrite !== false;
}

/** Whether a piece of the house itself throws a lamp's shadow, whatever the sun's rule told it. */
export function stands(o: Thing): boolean {
  return lampSolid(o.material) && !standsAside(o);
}

/** Whether a thing is a weapon off the rack (`player/weapons.ts` marks its materials): in a hand or on a back, and rigid, so its own bounds say where it stands though three is told never to cull it. */
function carried(o: Thing): boolean {
  return !Array.isArray(o.material) && o.material.userData.swgRack === true;
}

/**
 * Whether a thing met in the walk throws a lamp's shadow: what casts anyway, a body whose casting its distance rule turned off (by its shade alone
 * where it has one, never by the pieces in it as well) and the weapon it carries, a prop too small for the sun's.
 */
export function lampCasts(o: Thing): boolean {
  if (o.castShadow === true) return true;
  if (o.isSkinnedMesh === true || carried(o)) return !standsAside(o) && lampSolid(o.material);
  return o.isInstancedMesh === true && o.userData.casterRadius !== undefined && lampSolid(o.material);
}

/** Whether a thing of a room may be drawn into the sheet at all, of the house or met in the walk, for what is built ahead of the first draw. */
export function mayCast(o: Thing): boolean {
  return lampCasts(o) || stands(o);
}

export class Casters {
  /** The things in the light of the lamps looked at, the first `n` of them, and the windows each stands in: a bit a window, the first thirty-two and the rest. */
  readonly things: Thing[] = [];
  n = 0;
  low = new Int32Array(1024);
  high = new Int32Array(1024);
  /** Two numbers a window: what it would show. */
  sums = new Int32Array(0);
  /** Things met that cast, in the last look, for the console. */
  met = 0;

  /** The places looked at: numbers a place as the sheet keeps them, with a spot's cosine and sine at its window's corners. */
  private active = 0;
  private lamp = new Float64Array(0);
  private first = new Int16Array(0);
  private cone = new Float64Array(0);
  /** A window's planes stand this far aslant, and what a radius counts for against them; the least share of its distance a thing must be. */
  private readonly slant = new Float64Array(3);
  private mask = 0;

  /** What is being looked at: its sphere, the windows it stands in, its two numbers. */
  private readonly ball = new Float64Array(4);
  private readonly hit = new Int32Array(2);
  private readonly h = new Int32Array(2);

  /** The body under whose root the walk is, and the skeleton looked over last, which the parts of one body share. */
  private body: CountsWalks | null = null;
  private bones: THREE.Skeleton | null = null;
  private readonly boneBall = new Float64Array(4);
  private readonly boneH = new Int32Array(2);
  private known = new WeakMap<THREE.Skeleton, number>();
  private knownN = 0;
  private readonly knownWalks = new Int32Array(BODIES);
  private readonly knownH = new Int32Array(BODIES * 2);
  private readonly knownBall = new Float64Array(BODIES * 4);

  /** A look begins: the lamps of `sheet` whose light is in the picture (`seen`, one a place), and the layers the rooms' pass sees. */
  begin(sheet: LampSheet, seen: Uint8Array, mask: number): void {
    const { places } = sheet;
    if (this.first.length < places) {
      this.first = new Int16Array(places);
      this.lamp = new Float64Array(places * PLACE.size);
      this.cone = new Float64Array(places * 2);
    }
    if (this.sums.length !== sheet.windows * 2) this.sums = new Int32Array(sheet.windows * 2);
    this.mask = mask;
    this.n = 0;
    this.met = 0;
    this.bones = null;
    this.body = null;
    const wide = sheet.wide;
    this.slant[0] = wide;
    this.slant[1] = Math.sqrt(1 + wide * wide);
    // Two texels across: a texel is this share of the distance.
    this.slant[2] = (2 * wide) / sheet.side;
    let k = 0;
    for (let p = 0; p < places; p++) {
      if (seen[p] !== 1) continue;
      for (let i = 0; i < PLACE.size; i++) this.lamp[k * PLACE.size + i] = sheet.at[p * PLACE.size + i];
      this.first[k] = sheet.placeFirst[p];
      const half = sheet.at[p * PLACE.size + PLACE.half];
      const corner = half > 0 ? Math.atan(Math.SQRT2 * Math.tan(half) * wide) : 0;
      this.cone[k * 2] = Math.cos(corner);
      this.cone[k * 2 + 1] = Math.sin(corner);
      // A window's sum begins with the lamp itself, so that one which moved is never taken for what it was.
      this.h[0] = 0x2f0b4c47;
      this.h[1] = 0x1b873593;
      for (let i = 0; i < PLACE.size; i++) {
        doubles[0] = sheet.at[p * PLACE.size + i];
        this.mix();
      }
      const windows = sheet.placeWindows[p];
      for (let w = this.first[k]; w < this.first[k] + windows; w++) {
        this.sums[w * 2] = this.h[0];
        this.sums[w * 2 + 1] = this.h[1];
      }
      k++;
    }
    this.active = k;
  }

  /** The house's own: what stands in every one of its rooms, seen or not. */
  house(b: House): void {
    const { interior, furniture, doors } = b;
    for (let i = 0; i < interior.length; i++) this.standing(interior[i] as Thing);
    if (furniture !== undefined) for (let i = 0; i < furniture.length; i++) if (furniture[i].routed && furniture[i].ready) this.standing(furniture[i].mesh as Thing);
    if (doors === undefined || !doors.ready) return;
    for (let i = 0; i < doors.outer.length; i++) this.standing(doors.outer[i] as Thing);
    for (let i = 0; i < doors.inner.length; i++) this.standing(doors.inner[i] as Thing);
  }

  private standing(o: Thing): void {
    if (stands(o) && !isQuarantined(o)) this.meet(o);
  }

  /** The scene walked for the rest: nothing under a thing not shown, and of what is shown what stands on a layer the rooms' pass sees. */
  walk(o: THREE.Object3D): void {
    if (o.visible === false) return;
    const t = o as Thing;
    const was = this.body;
    const root = o as unknown as CountsWalks;
    if (root.marksPoses !== undefined) this.body = root;
    if ((o.layers.mask & this.mask) !== 0 && (t.isMesh === true || t.isLine === true || t.isPoints === true) && lampCasts(t)) this.meet(t);
    const c = o.children;
    for (let i = 0; i < c.length; i++) this.walk(c[i]);
    this.body = was;
  }

  /** Nobody is held on to past the frame. */
  release(): void {
    for (let i = 0; i < this.things.length; i++) (this.things as (Thing | null)[])[i] = null;
    this.n = 0;
    this.bones = null;
  }

  private meet(o: Thing): void {
    this.met++;
    const material = o.material;
    const many = Array.isArray(material);
    // (Nothing to draw, nothing to stop the light: a batch with none of its copies here, an empty mesh.)
    if ((!many && material.visible === false) || (o.isInstancedMesh === true && o.count === 0) || o.geometry.drawRange.count === 0) return;
    const skinned = o.isSkinnedMesh === true && !!o.skeleton;
    if (skinned) this.bodyBall(o);
    else if (!this.meshBall(o)) {
      // Its bounds say nothing (it is drawn where a program puts it): it counts in every window looked at.
      this.ball[3] = Infinity;
    }
    if (!this.reaches()) return;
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
    for (let half = 0; half < 2; half++) {
      for (let b = hit[half]; b !== 0; b &= b - 1) {
        const w = (half * 32 + 31 - Math.clz32(b & -b)) * 2;
        sums[w] += h[0];
        sums[w + 1] += h[1];
      }
    }
    const k = this.n++;
    if (k === this.low.length) this.grow();
    this.things[k] = o;
    this.low[k] = hit[0];
    this.high[k] = hit[1];
  }

  private grow(): void {
    const low = new Int32Array(this.low.length * 2);
    const high = new Int32Array(this.high.length * 2);
    low.set(this.low);
    high.set(this.high);
    this.low = low;
    this.high = high;
  }

  /** The windows the sphere in `ball` stands in, into `hit`; false for none. */
  private reaches(): boolean {
    const { ball, hit, lamp, first, cone, slant } = this;
    const r = ball[3];
    let low = 0;
    let high = 0;
    for (let i = 0; i < this.active; i++) {
      const q = i * PLACE.size;
      const x = ball[0] - lamp[q];
      const y = ball[1] - lamp[q + 1];
      const z = ball[2] - lamp[q + 2];
      const d2 = x * x + y * y + z * z;
      const far = lamp[q + PLACE.far] + r;
      if (d2 > far * far || r * r < slant[2] * slant[2] * d2) continue;
      let bits = 0;
      if (lamp[q + PLACE.half] > 0) {
        // How far its middle stands outside the cone round the window's corners, metres.
        const along = x * lamp[q + PLACE.dx] + y * lamp[q + PLACE.dy] + z * lamp[q + PLACE.dz];
        if (d2 <= r * r || Math.sqrt(Math.max(0, d2 - along * along)) * cone[i * 2] - along * cone[i * 2 + 1] <= r) bits = 1;
      } else {
        const m = r * slant[1];
        const ax = Math.abs(x);
        const ay = Math.abs(y);
        const az = Math.abs(z);
        const yz = Math.max(ay, az) - m;
        const xz = Math.max(ax, az) - m;
        const xy = Math.max(ax, ay) - m;
        const t = slant[0];
        if (t * x >= yz) bits |= 1;
        if (-t * x >= yz) bits |= 2;
        if (t * y >= xz) bits |= 4;
        if (-t * y >= xz) bits |= 8;
        if (t * z >= xy) bits |= 16;
        if (-t * z >= xy) bits |= 32;
      }
      const f = first[i];
      if (f < 32) {
        low |= bits << f;
        if (f > 32 - FACES) high |= bits >>> (32 - f);
      } else high |= bits << (f - 32);
    }
    hit[0] = low;
    hit[1] = high;
    return (low | high) !== 0;
  }

  /** A mesh's own bounds into `ball`, as three tests them against a camera; false where it is one never culled, but for a weapon. */
  private meshBall(o: Thing): boolean {
    if (o.frustumCulled === false && o.isInstancedMesh !== true && !carried(o)) return false;
    if (o.boundingSphere === null) o.computeBoundingSphere!();
    else if (o.boundingSphere === undefined && o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere();
    const s = o.boundingSphere ?? o.geometry.boundingSphere!;
    const c = s.center;
    const m = o.matrixWorld.elements;
    const { ball } = this;
    ball[0] = m[0] * c.x + m[4] * c.y + m[8] * c.z + m[12];
    ball[1] = m[1] * c.x + m[5] * c.y + m[9] * c.z + m[13];
    ball[2] = m[2] * c.x + m[6] * c.y + m[10] * c.z + m[14];
    ball[3] = s.radius * Math.sqrt(Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6], m[8] * m[8] + m[9] * m[9] + m[10] * m[10]));
    return true;
  }

  /** A body's bones and the flesh round them into `ball`, and all its bones as two numbers. The parts of one body share the look, and one nobody posed since keeps it. */
  private bodyBall(o: Thing): void {
    const { ball, boneBall, boneH } = this;
    const bones = o.skeleton;
    if (this.bones !== bones) {
      this.bones = bones;
      const counted = this.body !== null && this.body.marksPoses === true ? this.body.walks : -1;
      let slot = -1;
      if (counted >= 0) {
        const s = this.known.get(bones);
        if (s !== undefined) slot = s;
        else {
          if (this.knownN === BODIES) {
            this.known = new WeakMap<THREE.Skeleton, number>();
            this.knownN = 0;
          }
          slot = this.knownN++;
          this.known.set(bones, slot);
          this.knownWalks[slot] = -1;
        }
      }
      if (slot >= 0 && this.knownWalks[slot] === counted) {
        for (let k = 0; k < 4; k++) boneBall[k] = this.knownBall[slot * 4 + k];
        boneH[0] = this.knownH[slot * 2];
        boneH[1] = this.knownH[slot * 2 + 1];
      } else {
        this.boneLook(bones);
        if (slot >= 0) {
          this.knownWalks[slot] = counted;
          for (let k = 0; k < 4; k++) this.knownBall[slot * 4 + k] = boneBall[k];
          this.knownH[slot * 2] = boneH[0];
          this.knownH[slot * 2 + 1] = boneH[1];
        }
      }
    }
    const g = o.geometry;
    if (g.boundingSphere === null) g.computeBoundingSphere();
    const m = o.matrixWorld.elements;
    ball[0] = boneBall[0];
    ball[1] = boneBall[1];
    ball[2] = boneBall[2];
    ball[3] = boneBall[3] + Math.max(FLESH_M, FLESH_SHARE * g.boundingSphere!.radius * Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]));
  }

  /** A skeleton's bones looked over: the ball round them, and every number of them mixed into two. */
  private boneLook(skeleton: THREE.Skeleton): void {
    const { h, boneBall } = this;
    const bones = skeleton.bones;
    h[0] = 0x51ed270b;
    h[1] = 0x4cf5ad43;
    let lx = Infinity;
    let ly = Infinity;
    let lz = Infinity;
    let hx = -Infinity;
    let hy = -Infinity;
    let hz = -Infinity;
    for (let j = 0; j < bones.length; j++) {
      const m = bones[j].matrixWorld.elements;
      for (let k = 0; k < 16; k++) {
        doubles[0] = m[k];
        this.mix();
      }
      lx = Math.min(lx, m[12]);
      ly = Math.min(ly, m[13]);
      lz = Math.min(lz, m[14]);
      hx = Math.max(hx, m[12]);
      hy = Math.max(hy, m[13]);
      hz = Math.max(hz, m[14]);
    }
    boneBall[0] = (lx + hx) / 2;
    boneBall[1] = (ly + hy) / 2;
    boneBall[2] = (lz + hz) / 2;
    const x = hx - boneBall[0];
    const y = hy - boneBall[1];
    const z = hz - boneBall[2];
    boneBall[3] = Math.sqrt(x * x + y * y + z * z);
    this.boneH[0] = h[0];
    this.boneH[1] = h[1];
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
}
