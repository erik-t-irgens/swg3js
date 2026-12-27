// The murk of a world's places on the card: the pictures its map is laid in, the frame's numbers beside them, and the one rule for it.
// The rule answers one question, how much extra air lies on a stretch of a way, and never "how thick is it here", so a swamp keeps its
// murk whoever looks at it from wherever they stand. The haze's own cells ask it a step at a time (`airTables.ts`' `hazeLight`), and
// nobody else on the card does: whoever draws reads the haze.
//
// The layer. At a point, `z` is its height over the surface straight below it (metres), `H` the layer's height and `E` the extra air at
// that surface, per km. The air is E from the surface down, E (1 - z/H)^2 up to H and nought above: it meets nought softly, so the layer has
// no lid to be seen, and it stays whole below the surface, so the air beside a ridge's edge and the air just over it agree.
//
// Its light. Mist is water and loses no light: it takes light out of a beam evenly over the colours and gives it all back, in the haze's
// own colour. So the sun's straight light is thinned by the murk above a place, what it loses there comes back from all round, and the
// light of the whole sky comes down through the same layer. The sums are two streams' for a layer that loses nothing (Meador and Weaver
// 1980), with the narrow forward part of the scattering left in the beam (Joseph, Wiscombe and Weinman 1976).
//
// The height is the game's own flat one (the camera's and what the way climbs), as the land is drawn flat to the horizon: never the haze's
// height over the planet's sphere, which stands 45 m higher at 24 km.
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { MURK, MURK_METRES, MURK_POINTS, type Murk } from './murkApi.ts';
import { HAZE_OFF } from './murkNatural.ts';
import { NaturalHeld, naturalAt, naturalNow, naturalOnCard } from './murkNaturalCard.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// ---------------------------------------------------------------- the rule in numbers

/** How much of the surface's extra air there is `z` metres over it. */
export function murkShare(z: number, H: number): number {
  if (z <= 0) return 1;
  if (z >= H) return 0;
  const q = 1 - z / H;
  return q * q;
}

/** All of the layer below a height, as metres of its thickest air: nought at the surface, H/3 from its top on. */
export function murkUnder(z: number, H: number): number {
  if (z <= 0) return z;
  if (z >= H) return H / 3;
  const q = 1 - z / H;
  return (H / 3) * (1 - q * q * q);
}

/** A stretch that climbs less than this share of the layer's height is taken as level. */
const MURK_LEVEL = 0.01;

/** The mean share on a straight stretch whose ends stand `za` and `zb` over the surface. A stretch all but level takes its middle's, where the sum would be nought over nought. */
export function murkMean(za: number, zb: number, H: number): number {
  const climb = zb - za;
  return Math.abs(climb) < MURK_LEVEL * H ? murkShare((za + zb) / 2, H) : (murkUnder(zb, H) - murkUnder(za, H)) / climb;
}

/** The layer's height in force, metres: a trial's own (`murkNatural.ts`) where it is drawn. */
export const murkHeight = (m: Murk): number => (naturalNow(m.natural) && m.natural.tall ? m.natural.heightM : m.heightM);
/** Whether any murk is drawn. */
export const murkDrawn = (m: Murk): boolean => m.on && !m.underWater && m.natural?.way !== HAZE_OFF;

/**
 * The numbers of a map's four points round a place blended, as the card's filter does it: the extra air there at the levels and strength in
 * force (per km), and the surface's height (m), into `out`. `long` is the stretch it is asked for, metres, which only a trial's own rule reads.
 */
export function murkAt(m: Murk, x: number, z: number, out: { extra: number; surface: number }, long = MURK_METRES): void {
  const most = MURK_POINTS - 1;
  const u = Math.min(Math.max((x - m.midX) / m.metres + most / 2, 0), most);
  const v = Math.min(Math.max((z - m.midZ) / m.metres + most / 2, 0), most);
  const i = Math.min(Math.floor(u), most - 1);
  const j = Math.min(Math.floor(v), most - 1);
  out.extra = 0;
  out.surface = 0;
  for (let k = 0; k < 4; k++) {
    const w = (k & 1 ? u - i : i + 1 - u) * (k & 2 ? v - j : j + 1 - v);
    const at = ((j + (k >> 1)) * MURK_POINTS + i + (k & 1)) * 4;
    for (let l = 0; l < 4; l++) out.extra += w * m.strength * m.levels[l] * THREE.DataUtils.fromHalfFloat(m.low[at + l]);
    out.extra += w * m.strength * m.levels[4] * THREE.DataUtils.fromHalfFloat(m.high[at]);
    out.surface += w * THREE.DataUtils.fromHalfFloat(m.high[at + 1]);
  }
  if (naturalNow(m.natural)) naturalAt(m.natural, x, z, long, out);
}

/**
 * How much the murk between two points takes out of a light that goes from one to the other, as its optical depth: exp(-this) is the
 * share that gets through. The way is walked in stretches of the map's own size, the ground and the extra air asked at each one's middle.
 */
export function murkBetween(m: Murk, a: THREE.Vector3, b: THREE.Vector3): number {
  if (!murkDrawn(m)) return 0;
  const long = a.distanceTo(b);
  const n = Math.max(1, Math.ceil(long / MURK_METRES));
  const here = { extra: 0.5, surface: 0.5 };
  const H = murkHeight(m);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) / n;
    murkAt(m, a.x + (b.x - a.x) * c, a.z + (b.z - a.z) * c, here);
    if (here.extra > 0) sum += here.extra * murkMean(a.y + ((b.y - a.y) * i) / n - here.surface, a.y + ((b.y - a.y) * (i + 1)) / n - here.surface, H);
  }
  return (sum * long) / n / 1000;
}

// ---------------------------------------------------------------- the pictures and the frame's numbers

/** What a cell's own murk is stored times (a power of two, so nothing is lost by it): a thin one stands clear of a half float's smallest numbers, and 250 of it, which nothing comes through, under its greatest. */
export const MURK_STORE = 256;

/** The map laid on the card and the numbers the haze asks beside it, each written in place. */
export class MurkHeld {
  /** The extra air at the weather's first four levels; the fifth's, and the surface's height. Made once at their one size and never again, so no program that reads them is. */
  readonly low: THREE.DataTexture;
  readonly high: THREE.DataTexture;
  /** The layer's height (m), and 1 while there is any murk. */
  readonly layer = new THREE.Vector2(300.5, 0.5);
  /** The camera's place on the pictures (across and along), what a metre is there, and the fifth level's share times the strength. */
  readonly place = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** The first four levels' shares times the strength. */
  readonly levels = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** What a trial lays over it (`murkNaturalCard.ts`): nothing while its last number is nought. */
  readonly natural = new NaturalHeld();
  private laid = 0;
  private readonly from: Murk;

  constructor(from: Murk = MURK) {
    this.from = from;
    const picture = (words: Uint16Array, name: string): THREE.DataTexture => {
      const t = new THREE.DataTexture(words as Uint16Array<ArrayBuffer>, MURK_POINTS, MURK_POINTS, THREE.RGBAFormat, THREE.HalfFloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.name = name;
      t.needsUpdate = true;
      return t;
    };
    this.low = picture(from.low, 'air-murk-low');
    this.high = picture(from.high, 'air-murk-high');
    this.layer.y = 0;
  }

  /**
   * Once a frame, for the camera whose world matrix's numbers are `eye`: the map laid again where it was written again, and the numbers. The
   * clear air in force and how far the wind has carried the clouds are the trial's alone (`NaturalHeld.write`).
   */
  write(eye: ArrayLike<number>, air: ArrayLike<number> | null = null, wind: ArrayLike<number> | null = null): void {
    const m = this.from;
    if (m.version !== this.laid) {
      this.laid = m.version;
      this.low.needsUpdate = true;
      this.high.needsUpdate = true;
    }
    const k = murkDrawn(m) ? m.strength : 0;
    this.natural.write(m.natural, eye, air, wind);
    this.layer.x = murkHeight(m);
    this.layer.y = k > 0 ? 1 : 0;
    const each = 1 / (m.metres * MURK_POINTS);
    const p = this.place;
    p.x = 0.5 + (eye[12] - m.midX) * each;
    p.y = 0.5 + (eye[14] - m.midZ) * each;
    p.z = each;
    p.w = m.levels[4] * k;
    const v = this.levels;
    v.x = m.levels[0] * k;
    v.y = m.levels[1] * k;
    v.z = m.levels[2] * k;
    v.w = m.levels[3] * k;
  }
}

// ---------------------------------------------------------------- the same rule on the card

/** A stretch of a way through the layer: its extra air (per km), and the layer's whole depth there and how much of it lies above the stretch's own murk. */
export interface MurkStretch {
  thick: Any;
  whole: Any;
  above: Any;
}

/** What a light gives the murk of a stretch, each a share of that light: what comes straight, what comes back from all round for what the beam lost on its way down, and how much of the sky's round light there is. */
export interface MurkLit {
  beam: Any;
  back: Any;
  round: Any;
}

/**
 * The rule's lines on the card, over the pictures and numbers of `held`. `K` is three's shading language; a test hands in a stand-in
 * that takes numbers, and runs these same lines.
 */
export function murkOnCard(held: { low: unknown; high: unknown; layer: unknown; place: unknown; levels: unknown; natural: { banks: unknown; tells: unknown; slide: unknown } }, K: Any = TSL): { on(): Any; stretch(way: Any, off: Any, height: Any, long: Any): MurkStretch; lit(s: MurkStretch, sine: Any, g: Any): MurkLit } {
  const { abs, clamp, exp, float, max, renderGroup, select, texture, uniform, vec2, vec4 } = K;
  const live = (v: unknown): Any => uniform(v).setGroup(renderGroup);
  const layer = live(held.layer);
  const place = live(held.place);
  const levels = live(held.levels);
  const natural = naturalOnCard(held.natural, K);
  const H = layer.x;
  const cut = (z: Any): Any => float(1).sub(clamp(z.div(H), 0, 1)).toVar();
  return {
    on: () => layer.y.greaterThan(0.5),
    /** `off` metres off the camera along `way` its middle lies, `height` metres up in the world; it is `long` metres long. */
    stretch(way, off, height, long) {
      const at = place.xy.add(vec2(way.x, way.z).mul(off).mul(place.z)).toVar('swgMurkAt');
      const low = vec4(texture(held.low, at).level(0)).toVar('swgMurkLow');
      const high = vec4(texture(held.high, at).level(0)).toVar('swgMurkHigh');
      const most = low.dot(levels).add(high.x.mul(place.w)).toVar('swgMurkMost');
      const rise = high.y.toVar('swgMurkRise');
      natural(way, off, long, most, rise);
      const third = H.div(3).toVar('swgMurkThird');
      // Below the surface its own depth, over the top the whole of the layer, by one line.
      const under = (z: Any): Any => {
        const q = cut(z);
        return third.mul(float(1).sub(q.mul(q).mul(q))).add(clamp(z, -1e6, 0));
      };
      const z = height.sub(rise).toVar('swgMurkZ');
      const climb = way.y.mul(long).toVar('swgMurkClimb');
      const a = under(z.sub(climb.mul(0.5))).toVar('swgMurkA');
      const b = under(z.add(climb.mul(0.5))).toVar('swgMurkB');
      const c = cut(z);
      const mean = select(abs(climb).lessThan(H.mul(MURK_LEVEL)), c.mul(c), b.sub(a).div(climb));
      return {
        thick: most.mul(mean).toVar('swgMurkThick'),
        whole: most.mul(third).div(1000).toVar('swgMurkWhole'),
        // Half the stretch's own murk lies above this and half below; a stretch under the surface is lit as the surface is.
        above: most.mul(third.sub(max(a, 0).add(max(b, 0)).mul(0.5))).div(1000).toVar('swgMurkAbove'),
      };
    },
    /** For a light whose height's sine there is `sine`, by the haze's forward glow `g`. A light lower than 0.05 goes the way of one at 0.05, 20 times the layer. */
    lit(s, sine, g) {
      const mu = max(sine, 0.05).toVar();
      const spread = float(1).sub(g.mul(g)).toVar();
      const t = s.above.mul(spread).toVar();
      const T = s.whole.mul(spread).toVar();
      const g1 = g.div(g.add(1)).toVar();
      const y = float(1).sub(g1).mul(0.75).toVar();
      const q = float(2).sub(g1.mul(3).mul(mu)).div(4).toVar();
      const deep = y.mul(T).add(1).toVar();
      const down = exp(t.div(mu).negate()).toVar();
      const beam = exp(s.above.div(mu).negate()).toVar();
      // What the layer sends back up, of the light that falls on a level square of it.
      const up = y.mul(T).add(q.sub(y.mul(mu)).mul(float(1).sub(exp(T.div(mu).negate())))).div(deep);
      const kept = float(1).sub(up).toVar();
      const lost = y.mul(mu).add(1).sub(q).mul(mu).mul(float(1).sub(down)).sub(y.mul(mu).mul(kept).mul(t));
      const back = lost.mul(2).add(mu.mul(down)).sub(mu.mul(kept)).div(2 * Math.PI).add(down.sub(beam).div(4 * Math.PI));
      return { beam, back: max(back, 0).toVar(), round: y.mul(T.sub(t)).mul(2).add(1).div(deep).toVar() };
    },
  };
}
