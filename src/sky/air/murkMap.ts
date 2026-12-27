// Where a world's areas lie, and the murk made of them: one map of the whole land, made behind the loading screen, that stays where it is.
//
// SWG paints its worlds with areas (a swamp, a town, the plains) as part of the terrain's own rules, so an area is a place and not
// something that happens to the player. `AreaMap` holds which area each point of the land belongs to and where its surface stands (the
// ground's, or the water's where that lies higher). What the weather draws of an area (its sky, sounds, rain) goes by how much of each lies
// round the player (`murkHere.ts`); its murk is worked out here for every point at once (`softMurk`) and drawn by the haze
// (`murkNodes.ts`), so a swamp is seen from the ridge above it and keeps its murk when the player leaves.
//
// The terrain is asked for its playable land at the map's own step, in its worker; the land beyond comes with the clouds' coarse ask.
// Everything else that names an area is laid over the terrain's before the murk is worked out: the owner's own places, the season's
// areas, an area held from the console. Their edges are as soft and as torn as the rest because of that.
//
// The frame of the map is the GAME's: the terrain's own x runs against it (game x = the layout's middle less raw x).
//
// Pure: no three, no DOM, so its worker, the game and the node tests run this very code.
import { MURK, MURK_LEVELS, MURK_METRES, MURK_POINTS } from './murkApi.ts';
import { tearOf } from './murkNoise.ts';
import { murkOf } from './murkRule.ts';

const N = MURK_POINTS;
const POINTS = N * N;
/** The column and the row of the map's middle point. */
const MID = (N - 1) / 2;

/** A square grid of the terrain's own rules, in its raw frame, as its worker answers it. */
export interface RawGrid {
  readonly startX: number;
  readonly startZ: number;
  readonly n: number;
  readonly step: number;
  readonly heights: ArrayLike<number>;
  readonly environments: ArrayLike<number>;
  readonly seasonal: ArrayLike<number>;
}

/** The heights to lay the owner's own hills over (`heightEdits.ts`'s `LayAsk`). */
interface Lay {
  raw: Float32Array | null;
  out: Float32Array | null;
  x0: number;
  dx: number;
  z0: number;
  dz: number;
  nx: number;
  nz: number;
}

/** What the map asks of a converted terrain (`SwgTerrain` is one). */
export interface AreaGround {
  readonly centerX: number;
  readonly centerZ: number;
  readonly template: { readonly mapWidthInMeters: number };
  readonly environmentFamilies: ReadonlyMap<number, { readonly name: string }>;
  /** The owner's own hills, which the terrain's rules know nothing of; null with none. */
  readonly heights?: { layIn(a: Lay): void } | null;
  generatePoles(startX: number, startZ: number, n: number, step: number): Promise<{ readonly heights: ArrayLike<number>; readonly environments: ArrayLike<number>; readonly seasonal: ArrayLike<number> } | null>;
  /** The water's surface at a place in the game's frame, far below everything where there is none. */
  waterAt(gx: number, gz: number): number;
}

/** What the owner's places say of the sky at a point (`places.ts`'s `PlaceIndex.skyAt`). */
export interface AreaPlaces<Kind> {
  skyAt(x: number, z: number, out: PlaceSaid<Kind>): unknown;
}
export interface PlaceSaid<Kind> {
  env: string | null;
  envFrom: string | null;
  weather: Kind | null;
  weatherFrom: string | null;
}
/** The id of the row that lies under a whole world (`places.ts`). */
const WORLD_ROW = 'world';

/** One area as the map numbers it: a name, and the weather a place of the owner's forces over it, each pair with a number of its own. */
export interface Area<Kind> {
  readonly name: string;
  readonly kind: Kind | null;
  /** The terrain's own id, `PLACE_AREA` where a place names it, `HELD_AREA` where the console holds it. */
  readonly id: number;
  /** The place that names it and the one that forces its weather, by their rows' ids; null for the terrain's own. */
  readonly place: string | null;
  readonly placeWeather: string | null;
  /** The first number with this very name and kind: a place that names the area it stands in is one area with it, with no edge between. */
  readonly as: number;
}
export const HELD_AREA = -1;
export const PLACE_AREA = -2;

/** Rows named in one step while a map is named again in play: the whole map in half a second, no step near a millisecond. */
const NAME_ROWS = 24;

/** Which area each point belongs to, and where its surface stands. One a page, its arrays kept from world to world. */
export class AreaMap<Kind extends string = string> {
  /** Moves by one each time the areas or the surface changed. */
  version = 0;
  /** Whether a world's areas stand in it. */
  on = false;
  midX = 0.5;
  midZ = 0.5;
  metres = MURK_METRES;
  readonly areas: Area<Kind>[] = [];
  /** Each point's area, by its number in `areas`. */
  ids = new Uint16Array(POINTS);
  /** The surface's height, metres. */
  readonly surface = new Float32Array(POINTS);
  /** The number of the area that covers the most of the playable land, by the terrain's own word: the world's ordinary ground. */
  common = 0;
  /** The terrain's own areas, and the season's laid over them. */
  private readonly own = new Uint8Array(POINTS);
  private readonly season = new Uint8Array(POINTS);
  /** How far the playable land reaches from the middle, in points; nought on a world whose terrain names no areas. */
  land = 0;
  private ground: AreaGround | null = null;
  /** The terrain's answers were laid since the areas were last named: the map is another one, whatever its names come to. */
  private relaid = false;

  // The naming, which may go a few rows at a time.
  private next = new Uint16Array(POINTS);
  private row = -1;
  private places: AreaPlaces<Kind> | null = null;
  private inSeason = false;
  private held: string | null = null;
  private counts = new Float64Array(64);
  /** The number of each of the terrain's own areas, by its id (0 to 255), or -1 until it is met. */
  private readonly terrainNumber = new Int32Array(256);
  /** The places' answer, written whole at every ask. */
  private readonly said: PlaceSaid<Kind>;

  /** `said` is the record the places write (`places.ts`'s `PlaceSky`). */
  constructor(said: PlaceSaid<Kind> = { env: null, envFrom: null, weather: null, weatherFrom: null }) {
    this.said = said;
  }

  /** A world's map begun, with nothing known of it: one unnamed area everywhere, which is what a world without converted terrain keeps. */
  begin(ground: AreaGround | null): void {
    this.ground = ground;
    this.on = false;
    this.relaid = false;
    this.row = -1;
    this.areas.length = 0;
    this.terrainNumber.fill(-1);
    this.own.fill(0);
    this.season.fill(0);
    this.surface.fill(0);
    this.metres = MURK_METRES;
    this.midX = 0;
    this.midZ = 0;
    this.land = 0;
    if (ground) {
      const half = ground.template.mapWidthInMeters / 2;
      while (half / this.metres > MID) this.metres *= 2;
      this.midX = ground.centerX;
      this.midZ = -ground.centerZ;
      this.land = Math.ceil(half / this.metres);
    }
  }

  /** Whether this world's terrain names areas at all. */
  get hasLand(): boolean {
    return this.land > 0;
  }

  /** The one ask over the playable land, at the map's own step. Null for a world without one, or where the terrain did not answer. */
  async askLand(): Promise<RawGrid | null> {
    const g = this.ground;
    if (!g || !this.land) return null;
    const n = 2 * this.land + 1;
    const start = -this.land * this.metres;
    const r = await g.generatePoles(start, start, n, this.metres);
    if (!r || r.heights.length < n * n) return null;
    return { startX: start, startZ: start, n, step: this.metres, heights: r.heights, environments: r.environments, seasonal: r.seasonal };
  }

  /**
   * The terrain's answers laid into the map: the playable land as it stands, and beyond it the clouds' coarse grid (`far`), its areas by
   * the nearest point and its heights between four. A coarse grid cuts across what lies between its points, so where the two meet
   * its heights are brought to the land's own over one coarse step. Without `far` the land's edge goes on.
   */
  lay(near: RawGrid, far: RawGrid | null): void {
    const g = this.ground;
    if (!g) return;
    this.relaid = true;
    const land = this.land;
    const n = near.n;
    let hills: ArrayLike<number> = near.heights;
    if (g.heights) {
      const raw = near.heights instanceof Float32Array ? near.heights : Float32Array.from(near.heights);
      const out = raw.slice();
      g.heights.layIn({ raw, out, x0: near.startX, dx: near.step, z0: near.startZ, dz: near.step, nx: n, nz: n });
      hills = out;
    }
    for (let j = 0; j < N; j++) {
      // Raw rows run as the game's; raw columns against them.
      const r = j - MID;
      const rIn = r < -land ? -land : r > land ? land : r;
      for (let i = 0; i < N; i++) {
        const c = MID - i;
        const cIn = c < -land ? -land : c > land ? land : c;
        const from = (rIn + land) * n + cIn + land;
        const at = j * N + i;
        this.own[at] = near.environments[from];
        this.season[at] = near.seasonal[from];
        let h = hills[from];
        const over = Math.max(Math.abs(c - cIn), Math.abs(r - rIn)) * this.metres;
        if (far && over > 0) {
          const k = nearest(far, c * this.metres, r * this.metres);
          this.own[at] = far.environments[k];
          this.season[at] = far.seasonal[k];
          const here = between(far, c * this.metres, r * this.metres);
          const join = over < far.step ? 1 - over / far.step : 0;
          h = here + join * (h - between(far, cIn * this.metres, rIn * this.metres));
        }
        const w = g.waterAt(this.midX + (i - MID) * this.metres, this.midZ + r * this.metres);
        this.surface[at] = w > h ? w : h;
      }
    }
  }

  /**
   * The areas named again from what lies over the terrain's now: the owner's places, whether the season is on, an area held from the
   * console over everything. Goes on in `step`; what stands is not touched until the whole is done.
   */
  name(places: AreaPlaces<Kind> | null, inSeason: boolean, held: string | null): void {
    this.places = places;
    this.inSeason = inSeason;
    this.held = held;
    this.counts.fill(0);
    this.row = 0;
  }

  /** Whether a naming is under way. */
  get naming(): boolean {
    return this.row >= 0;
  }

  /** A few rows more of the naming (all that are left with `whole`). True when it ended and the map is another than before. */
  step(whole = false): boolean {
    if (this.row < 0) return false;
    const last = whole ? N : Math.min(N, this.row + NAME_ROWS);
    for (; this.row < last; this.row++) this.nameRow(this.row);
    if (this.row < N) return false;
    this.row = -1;
    return this.take();
  }

  private nameRow(j: number): void {
    const next = this.next;
    const p = this.said;
    const z = this.midZ + (j - MID) * this.metres;
    const inLand = Math.abs(j - MID) <= this.land;
    const heldAt = this.held === null ? -1 : this.numberOf(this.held, null, HELD_AREA, null, null);
    // What the last point's place said, so a row across one place looks its number up once.
    let env: string | null = null;
    let kind: Kind | null = null;
    let envFrom: string | null = null;
    let kindFrom: string | null = null;
    let base = -1;
    let number = -1;
    for (let i = 0; i < N; i++) {
      const at = j * N + i;
      const id = this.inSeason && this.season[at] !== 0 ? this.season[at] : this.own[at];
      const ground = this.terrainArea(id);
      let area = ground;
      if (this.places) {
        this.places.skyAt(this.midX + (i - MID) * this.metres, z, p);
        if (p.env || p.weather) {
          if (p.env !== env || p.weather !== kind || p.envFrom !== envFrom || p.weatherFrom !== kindFrom || ground !== base) {
            env = p.env;
            kind = p.weather;
            envFrom = p.envFrom;
            kindFrom = p.weatherFrom;
            base = ground;
            number = env ? this.numberOf(env, kind, PLACE_AREA, envFrom, kindFrom) : this.numberOf(this.areas[ground].name, kind, this.areas[ground].id, null, kindFrom);
          }
          area = number;
        }
      }
      next[at] = heldAt >= 0 ? heldAt : area;
      if (inLand && Math.abs(i - MID) <= this.land) {
        // The world's ordinary ground is counted without the season, the places in it and what the console holds: they come and go.
        const under = this.places && p.env && p.envFrom === WORLD_ROW ? area : this.terrainArea(this.own[at]);
        this.counts[this.areas[under].as]++;
      }
    }
  }

  /** The naming's end: the new map in force where it differs from the one that stands. */
  private take(): boolean {
    let common = 0;
    for (let a = 1; a < this.areas.length; a++) if (this.counts[a] > this.counts[common]) common = a;
    let same = this.on && !this.relaid && common === this.common;
    const next = this.next;
    for (let k = 0; same && k < POINTS; k++) same = next[k] === this.ids[k];
    if (same) return false;
    this.common = common;
    this.next = this.ids;
    this.ids = next;
    this.relaid = false;
    this.on = true;
    this.version++;
    return true;
  }

  private terrainArea(id: number): number {
    const k = this.terrainNumber[id];
    if (k >= 0) return k;
    return (this.terrainNumber[id] = this.numberOf(this.ground?.environmentFamilies.get(id)?.name ?? '', null, id, null, null));
  }

  private numberOf(name: string, kind: Kind | null, id: number, place: string | null, placeWeather: string | null): number {
    const key = name.toLowerCase();
    let as = -1;
    for (let k = 0; k < this.areas.length; k++) {
      const a = this.areas[k];
      if (a.kind !== kind || a.name.toLowerCase() !== key) continue;
      if (as < 0) as = k;
      if (a.id === id && a.place === place && a.placeWeather === placeWeather) return k;
    }
    const k = this.areas.length;
    this.areas.push({ name, kind, id, place, placeWeather, as: as < 0 ? k : as });
    if (this.counts.length <= k) {
      const more = new Float64Array(this.counts.length * 2);
      more.set(this.counts);
      this.counts = more;
    }
    return k;
  }
}

const held = (k: number): number => (k < 0 ? 0 : k > N - 1 ? N - 1 : k);

/** The place in a raw grid's arrays of the point nearest a raw place, its edge held. */
function nearest(g: RawGrid, x: number, z: number): number {
  const top = g.n - 1;
  const i = Math.min(top, Math.max(0, Math.round((x - g.startX) / g.step)));
  const j = Math.min(top, Math.max(0, Math.round((z - g.startZ) / g.step)));
  return j * g.n + i;
}

/** A raw grid's height at a raw place, between its four points, its edge held. */
function between(g: RawGrid, x: number, z: number): number {
  const top = g.n - 1;
  const u = Math.min(top, Math.max(0, (x - g.startX) / g.step));
  const v = Math.min(top, Math.max(0, (z - g.startZ) / g.step));
  const i = Math.min(top - 1, Math.floor(u));
  const j = Math.min(top - 1, Math.floor(v));
  const fu = u - i;
  const fv = v - j;
  const h = g.heights;
  const k = j * g.n + i;
  return (h[k] * (1 - fu) + h[k + 1] * fu) * (1 - fv) + (h[k + g.n] * (1 - fu) + h[k + g.n + 1] * fu) * fv;
}

// ---------------------------------------------------------------- the murk

/** What the murk is made from: the map's points, and each area's extra air at the five levels (`murkOf`), five numbers an area. */
export interface MurkAsk {
  id: number;
  ids: Uint16Array;
  surface: Float32Array;
  murk: Float64Array;
  metres: number;
  /** How far the playable land reaches from the map's middle, in points. */
  land: number;
  /** The width over which one area's murk passes into the next one's, how far that edge is torn, and the ground about each point it lies level over, metres (`MURK_START`). */
  edgeM: number;
  tornM: number;
  settleM: number;
  /** The last answer's two pictures, lent to be written over: a slider drawn along asks several times a second, and 9 MB made each time stop the page when they are cleared away. */
  into?: MurkReply;
}
/** The two pictures of the map (`murkApi.ts`' `low` and `high`). */
export interface MurkReply {
  id: number;
  low: Uint16Array;
  high: Uint16Array;
}

const F32 = new Float32Array(1);
const U32 = new Uint32Array(F32.buffer);
/** A number as the bits of the nearest half float. */
export function halfBits(v: number): number {
  F32[0] = v;
  const b = U32[0];
  const sign = (b >>> 16) & 0x8000;
  const e = ((b >>> 23) & 255) - 112;
  const m = b & 0x7fffff;
  if (e >= 31) return sign | 0x7bff;
  if (e > 0) return sign | Math.min(0x7bff, ((e << 10) | (m >>> 13)) + ((m >>> 12) & 1));
  if (e < -10) return sign;
  const full = m | 0x800000;
  const down = 14 - e;
  return sign | ((full >>> down) + ((full >>> (down - 1)) & 1));
}

/** Metres the land past the playable one is averaged over, and the points over which that takes the playable land's place, half of them inside it. */
const OUTSIDE_M = 1500;
const OUTSIDE_JOIN = 16;

/** One number a point on two pages, the one written out of the other: `at` always holds the last. */
class Pages {
  at = new Float32Array(POINTS);
  private to = new Float32Array(POINTS);
  private readonly sums = new Float64Array(N);

  /**
   * The mean over a square `wide` metres across, twice over: once leaves the square itself standing at every corner. Its last points weigh by
   * the part of them it covers; the land's edge goes on. A square no wider than a step is the point alone.
   */
  spread(wide: number, metres: number): void {
    const half = wide / metres / 2;
    if (!(half > 0.5)) return;
    // Whole points on each side of the middle one, and the part of the next one.
    const whole = Math.floor(half - 0.5);
    const part = half - 0.5 - whole;
    const each = 1 / (2 * half);
    const a = this.at;
    const b = this.to;
    for (let t = 0; t < 2; t++) {
      for (let q = 0; q < POINTS; q += N) {
        // The running sum of the whole points about the first one.
        let sum = 0;
        for (let k = -whole; k <= whole; k++) sum += a[q + held(k)];
        for (let k = 0; k < N; k++) {
          const ahead = a[q + held(k + whole + 1)];
          b[q + k] = (sum + part * (a[q + held(k - whole - 1)] + ahead)) * each;
          sum += ahead - a[q + held(k - whole)];
        }
      }
      // Down the columns a whole row at a time, which is as the numbers lie.
      const sums = this.sums.fill(0);
      for (let k = -whole; k <= whole; k++) {
        const q = held(k) * N;
        for (let i = 0; i < N; i++) sums[i] += b[q + i];
      }
      for (let k = 0; k < N; k++) {
        const next = held(k + whole + 1) * N;
        const last = held(k - whole - 1) * N;
        const gone = held(k - whole) * N;
        const q = k * N;
        for (let i = 0; i < N; i++) {
          const ahead = b[next + i];
          a[q + i] = (sums[i] + part * (b[last + i] + ahead)) * each;
          sums[i] += ahead - b[gone + i];
        }
      }
    }
  }

  /** The land past the playable one averaged widely, passing into the playable land's own over a kilometre: its areas are told every 256 m alone, and those squares show from the air as a comb. */
  evenOutside(land: number, metres: number): void {
    const own = this.at.slice();
    this.spread(OUTSIDE_M, metres);
    const a = this.at;
    for (let j = 0; j < N; j++) {
      const v = Math.abs(j - MID);
      for (let i = 0; i < N; i++) {
        const u = Math.abs(i - MID);
        const out = ((u > v ? u : v) - land) / OUTSIDE_JOIN + 0.5;
        if (out >= 1) continue;
        const k = j * N + i;
        a[k] = out <= 0 ? own[k] : own[k] + (a[k] - own[k]) * out;
      }
    }
  }

  /** Every point's number taken from where `pull` says (`tearOf`), between that place's four points. */
  tear(pull: Float32Array): void {
    const from = this.at;
    const to = this.to;
    const top = N - 1.001;
    for (let k = 0, j = 0; j < N; j++) {
      for (let i = 0; i < N; i++, k++) {
        let u = i + pull[k * 2];
        let v = j + pull[k * 2 + 1];
        u = u < 0 ? 0 : u > top ? top : u;
        v = v < 0 ? 0 : v > top ? top : v;
        const p = Math.floor(u);
        const q = Math.floor(v);
        const a = u - p;
        const b = v - q;
        const at = q * N + p;
        to[k] = (from[at] * (1 - a) + from[at + 1] * a) * (1 - b) + (from[at + N] * (1 - a) + from[at + N + 1] * a) * b;
      }
    }
    this.at = to;
    this.to = from;
  }
}

/** Whether every area has the level's extra air that it had at the level before. */
function sameLevel(murk: Float64Array, l: number): boolean {
  for (let k = l; k < murk.length; k += MURK_LEVELS) if (murk[k] !== murk[k - 1]) return false;
  return true;
}

/**
 * The murk of every point and the ground it lies on, as the two pictures the card reads.
 *
 * One area's murk passes into the next one's over a soft edge, and the edge is torn: every point takes its murk from a little to one side, by
 * a slow noise, so SWG's boxes and circles are gone and a place still stands where it stands. Every level goes the same way, so what the rule
 * holds in order stays in order. The ground is averaged, so the murk lies level over it in the hollows.
 */
export function softMurk(ask: MurkAsk): MurkReply {
  const { ids, surface, murk, metres } = ask;
  const { low, high } = ask.into ?? { low: new Uint16Array(POINTS * 4), high: new Uint16Array(POINTS * 4) };
  const pages = new Pages();
  const pull = ask.tornM > 0 ? tearOf(ask.tornM / metres, metres) : null;
  for (let l = 0; l < MURK_LEVELS; l++) {
    // A level whose areas all stand as the last one's do is the last one's picture.
    if (l > 0 && sameLevel(murk, l)) {
      if (l < 4) for (let k = l; k < POINTS * 4; k += 4) low[k] = low[k - 1];
      else for (let k = 0; k < POINTS * 4; k += 4) high[k] = low[k + 3];
      continue;
    }
    for (let k = 0; k < POINTS; k++) pages.at[k] = murk[ids[k] * MURK_LEVELS + l];
    // The card reads between four points, which widens every edge by a step of its own, so the square is that much narrower.
    pages.spread(ask.edgeM - metres, metres);
    if (ask.land < MID) pages.evenOutside(ask.land, metres);
    if (pull) pages.tear(pull);
    const out = pages.at;
    const into = l < 4 ? low : high;
    // (A running sum may leave a hair under nought.)
    for (let k = 0, at = l < 4 ? l : 0; k < POINTS; k++, at += 4) into[at] = out[k] > 0 ? halfBits(out[k]) : 0;
  }
  pages.at.set(surface);
  pages.spread(ask.settleM, metres);
  for (let k = 0; k < POINTS; k++) high[k * 4 + 1] = halfBits(pages.at[k]);
  return { id: ask.id, low, high };
}

/** Each area's extra air at the five levels over the commonest ground's, from SWG's densities of each (`of`, five an area). */
export function murkTable(count: number, common: number, of: (area: number) => ArrayLike<number>): Float64Array {
  const out = new Float64Array(count * MURK_LEVELS);
  const base = of(common);
  const one = new Float64Array(MURK_LEVELS);
  for (let a = 0; a < count; a++) out.set(murkOf(of(a), base, one), a * MURK_LEVELS);
  return out;
}

/**
 * The record's map (`murkApi.ts`' `MURK`) kept to a world's areas and to the three sliders worked into it: made in a worker of its own, so
 * neither the loading screen nor a frame waits on it, and laid whole when it answers. One ask at a time: at every answer it is looked at
 * again whether that is still the map wanted, so a slider dragged ends in the map of where it was let go.
 */
export class MurkMaker {
  private worker: Worker | null = null;
  /** The worker could not be had once: the page makes the map itself. */
  private alone = false;
  private asked = 0;
  private busy = false;
  private from: AreaMap | null = null;
  private table: Float64Array | null = null;
  /** What the last ask went out with: where its map lies, and the three sliders. The edge is no number while a map is wanted whatever they say. */
  private midX = 0.5;
  private midZ = 0.5;
  private metres = MURK_METRES;
  private edgeM = Number.NaN;
  private tornM = 0.5;
  private settleKm = 0.5;
  private readonly waiting: (() => void)[] = [];
  /** How many maps were laid, and how long the last took from its ask, ms. */
  laid = 0;
  ms = 0;
  private t0 = 0;

  /** The murk of a map asked for, with each area's extra air (`murkTable`). A world where no area has any is one with no murk, and asks nothing. */
  make(map: AreaMap, table: Float64Array): void {
    let any = false;
    for (let k = 0; k < table.length; k++) if (table[k] > 0) any = true;
    if (!any || !map.hasLand) {
      this.stop();
      return;
    }
    this.from = map;
    this.table = table;
    this.edgeM = Number.NaN;
    this.step();
  }

  /** Once a frame, and at every answer, which lends its pictures: the map asked for where the one that stands or is on its way is not the one wanted. */
  step(into?: MurkReply): void {
    const map = this.from;
    if (this.busy || map === null || (MURK.edgeM === this.edgeM && MURK.tornM === this.tornM && MURK.settleKm === this.settleKm)) return;
    this.busy = true;
    this.t0 = performance.now();
    this.midX = map.midX;
    this.midZ = map.midZ;
    this.metres = map.metres;
    this.edgeM = MURK.edgeM;
    this.tornM = MURK.tornM;
    this.settleKm = MURK.settleKm;
    const ask: MurkAsk = { id: ++this.asked, ids: map.ids, surface: map.surface, murk: this.table!, metres: map.metres, land: map.land, edgeM: this.edgeM, tornM: this.tornM, settleM: this.settleKm * 1000, into };
    if (!this.worker && !this.alone) {
      try {
        this.worker = new Worker(new URL('./murkMap.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<MurkReply>) => this.take(e.data);
        this.worker.onerror = () => {
          this.worker?.terminate();
          this.worker = null;
          this.alone = true;
          console.warn('murk: its worker failed; the page makes the map itself');
          if (!this.busy) return;
          this.busy = false;
          this.edgeM = Number.NaN;
          this.step();
        };
      } catch {
        this.alone = true;
      }
    }
    if (this.worker) this.worker.postMessage(ask, into ? [into.low.buffer, into.high.buffer] : []);
    else this.take(softMurk(ask));
  }

  /** No murk from here on: another world, or one without. */
  stop(): void {
    MURK.on = false;
    // The next world's patches lie where the wind alone has them.
    MURK.drawn.went = Number.NaN;
    this.from = null;
    this.table = null;
    // Whatever is still being worked out is for a world that went.
    this.asked++;
    this.busy = false;
    this.answered();
  }

  /** Answers once the map wanted lies in the record. */
  settled(): Promise<void> {
    this.step();
    return this.busy ? new Promise((resolve) => this.waiting.push(resolve)) : Promise.resolve();
  }

  /** The worker let go as well. */
  dispose(): void {
    this.stop();
    this.worker?.terminate();
    this.worker = null;
  }

  private answered(): void {
    for (const f of this.waiting.splice(0)) f();
  }

  private take(r: MurkReply): void {
    // An answer for a world that went.
    if (r.id !== this.asked || !this.busy) return;
    this.busy = false;
    MURK.midX = this.midX;
    MURK.midZ = this.midZ;
    MURK.metres = this.metres;
    MURK.low.set(r.low);
    MURK.high.set(r.high);
    MURK.version++;
    MURK.on = true;
    this.laid++;
    this.ms = performance.now() - this.t0;
    this.step(r);
    if (!this.busy) this.answered();
  }
}
