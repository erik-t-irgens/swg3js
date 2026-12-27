// A trial (`murkNatural.ts`): what of it is worked out as the haze is drawn, laid over what the map of the places says of a stretch, on the card
// (`naturalOnCard`) and by the same rule in numbers (`naturalAt`):
//   the limit: the extra air E of a place comes in as E / sqrt(1 + (E/L)^2), so thin haze stays what it is and the thickest nears L and never
//   passes it. It bends and never cuts: a place that had more than another still has. What it takes off, E less that, is what fog could be made of;
//   the banks: gaps in it, and its top raised and lowered a little, out of one picture carried by the wind. They come after the limit, which
//   would press them flat.
// Everything is a number the frame reads, so no slider and no button builds a program, and a part left out leaves the numbers as they were.
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { F, KOSCHMIEDER } from './airParams.ts';
import { halfBits } from './murkMap.ts';
import { HAZE_OFF, NATURAL_NO_LIMIT_KM, NATURAL_START, type Natural } from './murkNatural.ts';
import { BANK_M, BANK_POINTS, banksPicture } from './murkNaturalMap.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Metres the top is raised and lowered by at the banks' first strength, more with more of it. */
const TOP_M = 30;
/** The stretch a point of the banks' first size is read for, in points: a longer one reads the size as much smaller, so no bank narrower than a cell of the haze comes and goes in it. */
const STRETCH_POINTS = 2;

/** Whether the trial is what the haze of the places is drawn by: asked for and its map there. */
export const naturalNow = (n: Natural | null | undefined): n is Natural => !!n && n.laid && n.way !== HAZE_OFF;

/** The banks' picture on the card and the trial's numbers beside it, each written in place. */
export class NaturalHeld {
  readonly banks: THREE.DataTexture;
  /** The most extra air there can be (per km; under nought as much as there is), how much a gap takes, what a metre is of the banks' picture, and how far the top is raised or lowered (m). */
  readonly tells = new THREE.Vector4(-0.5, 0.5, 0.5, 0.5);
  /** The camera's place on the banks' picture, what a metre of a stretch is in points of it over `STRETCH_POINTS`, and 1 while any of this is in force. */
  readonly slide = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);

  constructor() {
    const sizes = banksPicture().map(({ n, data }) => {
      const words = new Uint16Array(n * n * 4);
      for (let k = 0; k < n * n; k++) {
        words[k * 4] = halfBits(data[k * 2]);
        words[k * 4 + 1] = halfBits(data[k * 2 + 1]);
      }
      return { data: words, width: n, height: n };
    });
    const t = new THREE.DataTexture(sizes[0].data as Uint16Array<ArrayBuffer>, BANK_POINTS, BANK_POINTS, THREE.RGBAFormat, THREE.HalfFloatType);
    t.mipmaps = sizes as Any;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = false;
    t.name = 'air-murk-banks';
    t.needsUpdate = true;
    this.banks = t;
    this.slide.w = 0;
  }

  /**
   * Once a frame. `eye` is the camera's world matrix's numbers, `air` the clear air in force, `wind` how far the wind has carried the lowest
   * clouds since the clock began (`CloudRun.fullDrift`: across and along, metres, the same for every player); with none told, the banks
   * stay where the last one put them.
   */
  write(n: Natural | null | undefined, eye: ArrayLike<number>, air: ArrayLike<number> | null, wind: ArrayLike<number> | null): void {
    const v = this.slide;
    v.w = 0;
    if (!naturalNow(n)) return;
    let most = -1;
    if (n.limited && n.sightKm < NATURAL_NO_LIMIT_KM) {
      // As much as leaves the sight asked for, with the clear air there taking its own share of it.
      most = KOSCHMIEDER / n.sightKm - (air ? air[F.rayG] + air[F.mieS] + air[F.mieA] : 0);
      if (most < 0) most = 0;
    }
    n.most = most;
    n.thin = n.patchy ? n.patches : 0;
    n.topM = (TOP_M * n.thin) / NATURAL_START.patches;
    const by = n.drifts ? n.drift : 0;
    const each = NATURAL_START.sizeKm / (BANK_M * n.sizeKm);
    const first = Number.isNaN(n.went);
    if (first) n.asideX = n.asideZ = 0;
    if (wind) {
      // The wind has carried them thousands of km, so another drift laid on all of that would throw them somewhere else: they go on from where they stand.
      if (!first && by !== n.went) {
        n.asideX += wind[0] * (n.went - by);
        n.asideZ += wind[1] * (n.went - by);
      }
      n.goneX = wind[0] * by + n.asideX;
      n.goneZ = wind[1] * by + n.asideZ;
    }
    if (!first && each !== n.each) {
      // Another size, for the same reason: they grow and shrink about the camera's own place.
      const over = 1 - n.each / each;
      const x = (eye[12] - n.goneX) * over;
      const z = (eye[14] - n.goneZ) * over;
      n.asideX += x;
      n.asideZ += z;
      n.goneX += x;
      n.goneZ += z;
    }
    n.went = by;
    n.each = each;
    // In doubles, and only what is left of a whole picture handed on: a wind that has blown for years moves the banks as smoothly as one that began now.
    const x = (eye[12] - n.goneX) * n.each;
    const z = (eye[14] - n.goneZ) * n.each;
    v.x = x - Math.floor(x);
    v.y = z - Math.floor(z);
    v.z = (n.each * BANK_POINTS) / STRETCH_POINTS;
    v.w = most >= 0 || n.thin > 0 ? 1 : 0;
    const t = this.tells;
    t.x = most;
    t.y = n.thin;
    t.z = n.each;
    t.w = n.topM;
  }
}

/** The rule's lines on the card: for a stretch `long` metres long whose middle lies `off` metres along `way`, the extra air `most` and the surface's height `rise` as they stand with the trial in them, both variables of the shader. */
export function naturalOnCard(held: { banks: unknown; tells: unknown; slide: unknown }, K: Any = TSL): (way: Any, off: Any, long: Any, most: Any, rise: Any) => void {
  const { If, float, log, max, renderGroup, sqrt, texture, uniform, vec2 } = K;
  const live = (v: unknown): Any => uniform(v).setGroup(renderGroup);
  const tells = live(held.tells);
  const slide = live(held.slide);
  return (way, off, long, most, rise) => {
    If(slide.w.greaterThan(0.5), () => {
      If(tells.x.greaterThan(-0.5), () => {
        most.assign(most.mul(tells.x).div(sqrt(max(most.mul(most).add(tells.x.mul(tells.x)), 1e-12))));
      });
      If(tells.y.greaterThan(0), () => {
        const at = slide.xy.add(vec2(way.x, way.z).mul(off).mul(tells.z)).toVar('swgBanksAt');
        const size = log(max(long.mul(slide.z), 1)).mul(Math.LOG2E);
        const bank = texture(held.banks, at).level(size).toVar('swgBanks');
        most.assign(most.mul(float(1).sub(tells.y.mul(bank.x))));
        rise.assign(rise.add(tells.w.mul(bank.y)));
      });
    });
  };
}

const read = { gap: 0.5, top: 0.5 };
/** One size of the banks' picture at a place of it, between its four points, its edges joined; into `read`, `share` of it. */
function banksAt(size: number, u: number, v: number, share: number): void {
  const { n, data } = banksPicture()[size];
  const x = u * n - 0.5;
  const y = v * n - 0.5;
  const i = Math.floor(x);
  const j = Math.floor(y);
  for (let q = 0; q < 4; q++) {
    const w = share * (q & 1 ? x - i : i + 1 - x) * (q & 2 ? y - j : j + 1 - y);
    const at = ((((j + (q >> 1)) % n) + n) % n) * n + ((((i + (q & 1)) % n) + n) % n);
    read.gap += w * data[at * 2];
    read.top += w * data[at * 2 + 1];
  }
}

/** The same rule in numbers, by what the last frame drew with: what `naturalOnCard` makes of the extra air and the surface at a place, for a stretch `long` metres long, in place. */
export function naturalAt(n: Natural, x: number, z: number, long: number, out: { extra: number; surface: number }): void {
  if (n.most >= 0) out.extra = out.extra > 0 ? (out.extra * n.most) / Math.sqrt(out.extra * out.extra + n.most * n.most) : 0;
  if (n.thin <= 0) return;
  const size = Math.min(banksPicture().length - 1, Math.log2(Math.max(1, (long * n.each * BANK_POINTS) / STRETCH_POINTS)));
  const u = (x - n.goneX) * n.each;
  const v = (z - n.goneZ) * n.each;
  const low = Math.floor(size);
  read.gap = read.top = 0;
  banksAt(low, u - Math.floor(u), v - Math.floor(v), low + 1 - size);
  if (size > low) banksAt(low + 1, u - Math.floor(u), v - Math.floor(v), size - low);
  out.extra *= 1 - n.thin * read.gap;
  out.surface += n.topM * read.top;
}
