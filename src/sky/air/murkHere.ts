// What the player stands in: how much of each area lies in a square about them, out of the map of areas (`murkMap.ts`). The weather draws its
// sky, its rain, its shadows and its sounds at these shares (`weather.ts`), so they pass from one area to the next with the way walked and
// not with the clock: turning back on a border turns them back.
//
// The square is narrower than the strip over which one place's murk passes into the next one's: a place smaller than it never has its own sky
// whole, and SWG has many a few hundred metres across. Higher up it widens to twice the height over the ground: from a kilometre up no one
// stands in a swamp a hundred metres across.
//
// **Four areas are handed on, each less the fifth's share.** A list cut off at its end jumps when two areas change places there; taken
// off by the first one left out, an area comes in from nought and goes out to it. Two, each less the third's share, would not do: three
// areas meet far more often than five, and over some such corners the whole view would turn in one frame.
//
// Pure: no three, no DOM. A frame allocates nothing, and no number crosses a call: the place is written into fields.
import { MURK_POINTS } from './murkApi.ts';
import type { AreaMap } from './murkMap.ts';

/** Most areas handed on. */
export const HERE_MOST = 4;
/** The square's width on the ground, metres: a border passed on foot turns the sky over half a minute and not at a step. */
export const HERE_LEAST = 200;
/** The square never grows past this, metres: more would show a mix of lands, not where the player is. */
const HERE_WIDEST = 1000;
/**
 * How far another area's share must pass the strongest one's before it takes its place. What cannot be blended goes by the strongest whole
 * (the clouds' rain, `weather.ts`' `writeRows`), and a player standing on a border would else turn it over and back with every step.
 */
const HERE_LEAD = 0.02;

export class MurkHere {
  /** The place asked for, in the game's frame, metres; written by the caller before `work`. */
  x = 0.5;
  y = 0.5;
  z = 0.5;
  /** The areas handed on, the strongest first, by their numbers in the map, and the share of each: `count` of them, summing to 1. */
  readonly area = new Int32Array(HERE_MOST);
  readonly share = new Float64Array(HERE_MOST);
  count = 0;
  /** The area what cannot be blended goes by, and the one under the player's feet. */
  strongest = 0;
  feet = 0;
  /** The square's width, metres. */
  wide = 0.5;

  // The last ask, so nothing is counted again while nothing moved.
  private atX = 0.5;
  private atZ = 0.5;
  private atWide = -0.5;
  private atMap = -1;
  /** Each area's share, by its number, and the areas met. */
  private sum = new Float64Array(64);
  private met = new Int32Array(64);
  /** The strongest five. */
  private readonly top = new Int32Array(HERE_MOST + 1);
  private readonly topShare = new Float64Array(HERE_MOST + 1);

  /** Forget where the player was: the next `work` counts afresh, whatever stood. */
  reset(): void {
    this.atMap = -1;
    this.count = this.strongest = this.feet = 0;
  }

  /** Count the shares at (`x`, `y`, `z`). True when they were counted again. */
  work(map: AreaMap): boolean {
    const N = MURK_POINTS;
    const mid = (N - 1) / 2;
    const s = map.metres;
    // The place in the map's points, and the ground under it between four of them (never the ground's own word: a cliff's edge is a step).
    let u = (this.x - map.midX) / s + mid;
    let v = (this.z - map.midZ) / s + mid;
    u = u > 0 ? (u < N - 1.001 ? u : N - 1.001) : 0;
    v = v > 0 ? (v < N - 1.001 ? v : N - 1.001) : 0;
    const iu = Math.floor(u);
    const iv = Math.floor(v);
    const fu = u - iu;
    const fv = v - iv;
    const S = map.surface;
    const k = iv * N + iu;
    const ground = (S[k] * (1 - fu) + S[k + 1] * fu) * (1 - fv) + (S[k + N] * (1 - fu) + S[k + N + 1] * fu) * fv;
    const wide = Math.min(HERE_WIDEST, Math.max(HERE_LEAST, 2 * (this.y - ground)));
    const fresh = this.atMap !== map.version;
    if (!fresh && this.x === this.atX && this.z === this.atZ && wide === this.atWide) return false;
    this.atX = this.x;
    this.atZ = this.z;
    this.atWide = wide;
    this.wide = wide;
    if (fresh) this.remember(map);

    // Each point's area fills the step about it, so a point's cell runs from half a step before it to half a step after.
    const areas = map.areas;
    const ids = map.ids;
    const sum = this.sum;
    const met = this.met;
    const half = wide / s / 2;
    const u0 = (this.x - map.midX) / s + mid + 0.5 - half;
    const v0 = (this.z - map.midZ) / s + mid + 0.5 - half;
    const u1 = u0 + 2 * half;
    const v1 = v0 + 2 * half;
    const each = 1 / (4 * half * half);
    let n = 0;
    for (let j = Math.floor(v0); j < v1; j++) {
      const b = (v1 < j + 1 ? v1 : j + 1) - (v0 > j ? v0 : j);
      const row = (j < 0 ? 0 : j > N - 1 ? N - 1 : j) * N;
      for (let i = Math.floor(u0); i < u1; i++) {
        const a = (u1 < i + 1 ? u1 : i + 1) - (u0 > i ? u0 : i);
        const w = a * b;
        if (!(w > 0)) continue;
        const at = areas[ids[row + (i < 0 ? 0 : i > N - 1 ? N - 1 : i)]].as;
        if (sum[at] === 0) met[n++] = at;
        sum[at] += w * each;
      }
    }

    // The strongest five, the lower number first where two are level.
    const top = this.top;
    const best = this.topShare;
    let m = 0;
    for (let q = 0; q < n; q++) {
      const at = met[q];
      const share = sum[at];
      let to = m < HERE_MOST + 1 ? m : HERE_MOST + 1;
      while (to > 0 && (share > best[to - 1] || (share === best[to - 1] && at < top[to - 1]))) {
        if (to < HERE_MOST + 1) {
          top[to] = top[to - 1];
          best[to] = best[to - 1];
        }
        to--;
      }
      if (to < HERE_MOST + 1) {
        top[to] = at;
        best[to] = share;
        if (m < HERE_MOST + 1) m++;
      }
    }

    // What cannot be blended stays with its area until another leads by enough.
    if (fresh || best[0] > sum[this.strongest] + HERE_LEAD) this.strongest = top[0];
    this.feet = ids[Math.round(v) * N + Math.round(u)];
    for (let q = 0; q < n; q++) sum[met[q]] = 0;

    // Four, each less the fifth's share. Five all alike would leave nothing: what stood stays, or the first of them to begin with.
    const fifth = m > HERE_MOST ? best[HERE_MOST] : 0;
    const most = m < HERE_MOST ? m : HERE_MOST;
    let all = 0;
    for (let q = 0; q < most; q++) all += best[q] - fifth;
    if (all > 0) {
      let c = 0;
      for (let q = 0; q < most; q++) {
        const share = (best[q] - fifth) / all;
        if (!(share > 0)) continue;
        this.area[c] = top[q];
        this.share[c] = share;
        c++;
      }
      this.count = c;
    } else if (this.count === 0) {
      this.area[0] = top[0];
      this.share[0] = 1;
      this.count = 1;
    }
    return true;
  }

  /** Another map, or the same one with other areas: room for each of its numbers, and nothing carried over. */
  private remember(map: AreaMap): void {
    this.atMap = map.version;
    if (this.sum.length < map.areas.length) {
      this.sum = new Float64Array(map.areas.length * 2);
      this.met = new Int32Array(map.areas.length * 2);
    }
    this.sum.fill(0);
    this.count = 0;
  }
}
