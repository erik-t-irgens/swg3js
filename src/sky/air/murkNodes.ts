// The murk of a world's places on the card: the pictures its map is laid in, the frame's numbers beside them, and the one rule for it.
// The rule answers one question, how much extra air lies on a stretch of a way, and never "how thick is it here", so a swamp keeps its
// murk whoever looks at it from wherever they stand. The haze's own cells ask it a step at a time (`airTables.ts`' `hazeLight`), and
// nobody else on the card does: whoever draws reads the haze.
//
// The layer. At a point, `z` is its height over the surface straight below it (metres), `H` the layer's height and `E` the extra air at
// that surface, per km. The air is E from the surface down, E (1 - z/H)^2 up to H and nought above: it meets nought softly, so the layer has
// no lid to be seen, and it stays whole below the surface, so the air beside a ridge's edge and the air just over it agree.
//
// How much there is of it. The map and the weather tell what a place would have, T. What it has is T / sqrt(1 + (T/L)^2), L being as much as
// leaves the sight the owner asks for: thin haze stays what it is, and the thickest nears L and never passes it. It bends and never cuts, so a
// place that had more than another still has. What that takes off, T less what is left, is what fog low on the ground can be made of.
// After it come the patches: gaps in the murk, and its top raised and lowered a little, out of one picture the wind carries (`murkNoise.ts`).
// Before it they would be pressed flat. All of it is numbers the frame reads, so no slider builds a program.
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
import { F, KOSCHMIEDER } from './airParams.ts';
import { densities } from './airTwin.ts';
import { MURK, MURK_METRES, MURK_NO_LIMIT, MURK_NO_LIMIT_KM, MURK_POINTS, type HazeHere, type Murk } from './murkApi.ts';
import { halfBits } from './murkMap.ts';
import { PATCH_KM, PATCH_M, PATCH_POINTS, patchesPicture } from './murkNoise.ts';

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

/** Metres the layer's top is raised and lowered by with the patches at their most (1), and less with fewer. */
const TOP_M = 60;
/** The stretch the patches' largest size is read for, in points of it: a longer one reads the picture as much smaller, so no patch narrower than a cell of the haze comes and goes in it. */
const STRETCH_POINTS = 2;

/** One size of the patches' picture as the card holds it: half floats, four numbers a point, the first two of them read; and those two as the numbers they stand for, for a frame that asks here (a half float told by a call is a number made). */
interface PatchWords {
  data: Uint16Array;
  width: number;
  height: number;
  read: Float32Array;
}
let words: PatchWords[] | null = null;
/** The patches' picture in all its sizes (`patchesPicture`), made once for the page. */
function patchWords(): PatchWords[] {
  return (words ??= patchesPicture().map(({ n, data }) => {
    const out = new Uint16Array(n * n * 4);
    const read = new Float32Array(n * n * 2);
    for (let k = 0; k < n * n; k++) {
      out[k * 4] = halfBits(data[k * 2]);
      out[k * 4 + 1] = halfBits(data[k * 2 + 1]);
      read[k * 2] = THREE.DataUtils.fromHalfFloat(out[k * 4]);
      read[k * 2 + 1] = THREE.DataUtils.fromHalfFloat(out[k * 4 + 1]);
    }
    return { data: out, width: n, height: n, read };
  }));
}

const patch = { gap: 0.5, top: 0.5, u: 0.5, v: 0.5, share: 0.5 };
/** One size of the patches' picture at a place of it (`patch.u`, `patch.v`, which a call would make numbers of), between its four points, its edges joined: `patch.share` of it into `patch`. */
function patchAt(size: number): void {
  const { width: n, read } = patchWords()[size];
  const share = patch.share;
  const x = patch.u * n - 0.5;
  const y = patch.v * n - 0.5;
  const i = Math.floor(x);
  const j = Math.floor(y);
  for (let q = 0; q < 4; q++) {
    const w = share * (q & 1 ? x - i : i + 1 - x) * (q & 2 ? y - j : j + 1 - y);
    const at = (((((j + (q >> 1)) % n) + n) % n) * n + ((((i + (q & 1)) % n) + n) % n)) * 2;
    patch.gap += w * read[at];
    patch.top += w * read[at + 1];
  }
}

/**
 * What lies at a place by what the last frame drew with, as the card has it, into `out`: the extra air at the levels and strength in force
 * (per km), and the height the murk lies on (m). `long` is the stretch it is asked for, metres.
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
  const d = m.drawn;
  out.extra = out.extra > 0 ? (out.extra * d.most) / Math.sqrt(out.extra * out.extra + d.most * d.most) : 0;
  const size = Math.min(patchWords().length - 1, Math.log2(Math.max(1, (long * d.each * PATCH_POINTS) / STRETCH_POINTS)));
  const up = (x - d.goneX) * d.each;
  const vp = (z - d.goneZ) * d.each;
  const low = Math.floor(size);
  patch.gap = patch.top = 0;
  patch.u = up - Math.floor(up);
  patch.v = vp - Math.floor(vp);
  patch.share = low + 1 - size;
  patchAt(low);
  patch.share = size - low;
  if (size > low) patchAt(low + 1);
  out.extra *= 1 - m.patches * patch.gap;
  out.surface += TOP_M * m.patches * patch.top;
}

const atHeight = new Float64Array(3);
/** How thick the haze is at a place `out.y` metres up, as the last frame drew it: the clear air's at that height, and the place's own murk. */
export function hazeThick(m: Murk, air: ArrayLike<number>, x: number, z: number, out: HazeHere): void {
  densities(air, out.y / 1000, atHeight);
  out.thick = (air[F.mieS] + air[F.mieA]) * atHeight[1];
  if (!m.on || m.underWater || !(m.strength > 0)) return;
  murkAt(m, x, z, out);
  out.thick += out.extra * murkShare(out.y - out.surface, m.heightM);
}

// ---------------------------------------------------------------- the pictures and the frame's numbers

/** What a cell's own murk is stored times (a power of two, so nothing is lost by it): a thin one stands clear of a half float's smallest numbers, and 250 of it, which nothing comes through, under its greatest. */
export const MURK_STORE = 256;

/** The map laid on the card and the numbers the haze asks beside it, each written in place. */
export class MurkHeld {
  /** The extra air at the weather's first four levels; the fifth's, and the surface's height. Made once at their one size and never again, so no program that reads them is. */
  readonly low: THREE.DataTexture;
  readonly high: THREE.DataTexture;
  /** The patches' picture with all its smaller sizes, the same for every world. */
  readonly patches: THREE.DataTexture;
  /** The layer's height (m), 1 while there is any murk, the most extra air there can be (per km), and how far its top is raised and lowered (m). */
  readonly layer = new THREE.Vector4(450.5, 0.5, 0.5, 0.5);
  /** The camera's place on the map's pictures (across and along), what a metre is there, and the fifth level's share times the strength. */
  readonly place = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** The first four levels' shares times the strength. */
  readonly levels = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** The camera's place on the patches' picture, what a metre is there, and how much of the murk a gap takes. */
  readonly over = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  private laid = 0;
  private readonly from: Murk;

  constructor(from: Murk = MURK) {
    this.from = from;
    const picture = (data: Uint16Array, n: number, name: string): THREE.DataTexture => {
      const t = new THREE.DataTexture(data as Uint16Array<ArrayBuffer>, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.name = name;
      t.needsUpdate = true;
      return t;
    };
    this.low = picture(from.low, MURK_POINTS, 'air-murk-low');
    this.high = picture(from.high, MURK_POINTS, 'air-murk-high');
    const sizes = patchWords();
    this.patches = picture(sizes[0].data, PATCH_POINTS, 'air-murk-patches');
    this.patches.mipmaps = sizes as Any;
    this.patches.minFilter = THREE.LinearMipmapLinearFilter;
    this.patches.wrapS = this.patches.wrapT = THREE.RepeatWrapping;
    this.layer.y = 0;
  }

  /**
   * Once a frame: the map laid again where it was written again, and the numbers. `eye` is the camera's world matrix's numbers, `air` the clear
   * air in force, `wind` how far the wind has carried the lowest clouds since the clock began (`CloudRun.fullDrift`: across and along,
   * metres, the same for every player); while it stands still or none is told, so do the patches.
   */
  write(eye: ArrayLike<number>, air: ArrayLike<number>, wind: ArrayLike<number> | null): void {
    const m = this.from;
    if (m.version !== this.laid) {
      this.laid = m.version;
      this.low.needsUpdate = true;
      this.high.needsUpdate = true;
    }
    const k = m.on && !m.underWater ? m.strength : 0;
    this.layer.x = m.heightM;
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
    const d = m.drawn;
    d.most = MURK_NO_LIMIT;
    if (m.sightKm < MURK_NO_LIMIT_KM) {
      // As much as leaves the sight asked for, with the clear air there taking its own share of it.
      const left = KOSCHMIEDER / m.sightKm - (air[F.rayG] + air[F.mieS] + air[F.mieA]);
      d.most = left > 0 ? left : 0;
    }
    this.layer.z = d.most;
    this.layer.w = TOP_M * m.patches;
    this.carry(eye, wind);
    // In doubles, and only what is left of a whole picture handed on: a wind that has blown for years moves the patches as smoothly as one that began now.
    const x = (eye[12] - d.goneX) * d.each;
    const z = (eye[14] - d.goneZ) * d.each;
    const o = this.over;
    o.x = x - Math.floor(x);
    o.y = z - Math.floor(z);
    o.z = d.each;
    o.w = m.patches;
  }

  /** The patches carried by the wind and held where they stand while a slider of theirs moves. */
  private carry(eye: ArrayLike<number>, wind: ArrayLike<number> | null): void {
    const m = this.from;
    const d = m.drawn;
    const by = m.drift;
    const each = PATCH_KM / (PATCH_M * m.sizeKm);
    const first = Number.isNaN(d.went);
    if (first) d.asideX = d.asideZ = 0;
    if (wind) {
      // The wind has carried them thousands of km, so another drift laid on all of that would throw them somewhere else: they go on from where they stand.
      if (!first && by !== d.went) {
        d.asideX += wind[0] * (d.went - by);
        d.asideZ += wind[1] * (d.went - by);
      }
      d.goneX = wind[0] * by + d.asideX;
      d.goneZ = wind[1] * by + d.asideZ;
    }
    if (!first && each !== d.each) {
      // Another size, for the same reason: they grow and shrink about the camera's own place.
      const over = 1 - d.each / each;
      const x = (eye[12] - d.goneX) * over;
      const z = (eye[14] - d.goneZ) * over;
      d.asideX += x;
      d.asideZ += z;
      d.goneX += x;
      d.goneZ += z;
    }
    d.went = by;
    d.each = each;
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
export function murkOnCard(held: { low: unknown; high: unknown; patches: unknown; layer: unknown; place: unknown; levels: unknown; over: unknown }, K: Any = TSL): { on(): Any; stretch(way: Any, off: Any, height: Any, long: Any): MurkStretch; lit(s: MurkStretch, sine: Any, g: Any): MurkLit } {
  const { abs, clamp, exp, float, log, max, renderGroup, select, sqrt, texture, uniform, vec2, vec4 } = K;
  const live = (v: unknown): Any => uniform(v).setGroup(renderGroup);
  const layer = live(held.layer);
  const place = live(held.place);
  const levels = live(held.levels);
  const over = live(held.over);
  const H = layer.x;
  const L = layer.z;
  const cut = (z: Any): Any => float(1).sub(clamp(z.div(H), 0, 1)).toVar();
  return {
    on: () => layer.y.greaterThan(0.5),
    /** `off` metres off the camera along `way` its middle lies, `height` metres up in the world; it is `long` metres long. */
    stretch(way, off, height, long) {
      const at = place.xy.add(vec2(way.x, way.z).mul(off).mul(place.z)).toVar('swgMurkAt');
      const low = vec4(texture(held.low, at).level(0)).toVar('swgMurkLow');
      const high = vec4(texture(held.high, at).level(0)).toVar('swgMurkHigh');
      const told = low.dot(levels).add(high.x.mul(place.w)).toVar('swgMurkTold');
      const has = told.mul(L).div(sqrt(max(told.mul(told).add(L.mul(L)), 1e-12))).toVar('swgMurkHas');
      const atPatch = over.xy.add(vec2(way.x, way.z).mul(off).mul(over.z)).toVar('swgMurkAtPatch');
      const size = log(max(long.mul(over.z).mul(PATCH_POINTS / STRETCH_POINTS), 1)).mul(Math.LOG2E);
      const patch = vec4(texture(held.patches, atPatch).level(size)).toVar('swgMurkPatch');
      const most = has.mul(float(1).sub(over.w.mul(patch.x))).toVar('swgMurkMost');
      const third = H.div(3).toVar('swgMurkThird');
      // Below the surface its own depth, over the top the whole of the layer, by one line.
      const under = (z: Any): Any => {
        const q = cut(z);
        return third.mul(float(1).sub(q.mul(q).mul(q))).add(clamp(z, -1e6, 0));
      };
      const z = height.sub(high.y.add(layer.w.mul(patch.y))).toVar('swgMurkZ');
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
