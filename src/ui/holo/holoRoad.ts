// The way a race goes, as the map under it shows it: the stretch of the course ahead of you, cut where the map ends.
//
// A course comes as one line (`roadOf`), its points eight metres apart where its road is drawn and a kilometre and more where there
// are only gates. So it is walked by metres and not by points, and a stretch that leaves the plate is cut at the rim rather than
// left out for having an end beyond it. What is behind you is not drawn, nor another part of the course that only passes by.
//
// Where a course has a drawn road you are at the nearest point of it between the last gate and the next. With gates alone nobody
// knows the way between two of them but that it ends at the next, so there the line begins at you.
//
// Everything is in kept arrays and fields, and every fraction goes from one part to the next through one of them: a frame makes nothing.
//
// Pure: no page, no three. Rule for this file (node runs it with type stripping): every value import with its `.ts`.
import { ROAD_STRIDE, type HoloView } from './holoView.ts';

/** How much of the way shows, in lengths of the map's reach (well past the plate's far rim, for a road that winds), and how far behind you it begins (m). */
const LENGTHS = 2.2;
const BEHIND = 20;
/** How far out on the plate it is cut. */
const RIM = 0.97;
/** What a metre along the road counts against a metre off it, in finding you: of two parts of a hairpin the one you were on a moment ago is yours. */
const STAY = 0.05;
/** The most stretches of it there can be. */
const MOST = 200;

/** A stretch's row: its two ends on the plate (right, away), the same two in the world (x, z), how far along what is shown each is (0 to 1), and half the road's width at each. */
export const STRETCH = 12;

export class HoloRoad {
  /** The stretches on the plate, near to far, and how many. */
  readonly rows = new Float64Array(MOST * STRETCH);
  n = 0;
  /** Where on a drawn road you are, in metres from its first point, and which road and which gate that was worked out for. */
  at = 0.5;
  private of: Float64Array | null = null;
  private gate = -2;
  /** What the map is turned by, where you are, how far it reaches and how far back from the plate's middle you stand. */
  private sin = 0.5;
  private cos = 0.5;
  private x = 0.5;
  private z = 0.5;
  private reach = 1.5;
  private off = 0.5;
  /** The stop before and this one: in the world, half as wide as the road is there, and how far along what is shown. */
  private x0 = 0.5;
  private z0 = 0.5;
  private h0 = 0.5;
  private s0 = 0.5;
  private x1 = 0.5;
  private z1 = 0.5;
  private h1 = 0.5;
  private s1 = 0.5;
  /** A place on the road, in metres from its first point, and the piece it is on. */
  private ask = 0.5;
  private piece = 0;
  /** How far all of what is shown goes (m), and how much of it has been laid. */
  private far = 1.5;
  private gone = 0.5;

  /** Where you stand on the plate, and then the stretches there are now, out of the record. */
  back(off: number): this {
    this.off = off;
    return this;
  }
  lay(v: HoloView): void {
    this.n = 0;
    const many = v.roadAlong.length - 1;
    if (v.roadN < 2 || many < 1 || !(v.roadAlong[many] > 1)) return;
    this.sin = Math.sin(v.heading);
    this.cos = Math.cos(v.heading);
    this.x = v.x;
    this.z = v.z;
    this.reach = v.reach;
    this.far = v.reach * LENGTHS;
    this.gone = 0;
    // Stops a fortieth of the reach apart or less, at whole steps along the road: they stand still on the land as you go.
    let step = 8;
    while (step * 40 < v.reach) step *= 2;
    if (v.roadDrawn) {
      this.find(v);
      this.ask = this.at - BEHIND;
    } else {
      if (v.roadNext < 0 || v.roadNext >= v.roadGates.length) return;
      this.ask = v.roadGates[v.roadNext];
      this.toGate(v, step);
    }
    this.onward(v, step);
  }

  /** From you straight to the next gate, which `ask` is at. */
  private toGate(v: HoloView, step: number): void {
    const at = this.ask;
    this.wrap(v);
    this.seek(v);
    this.point(v);
    const dx = this.x1 - v.x;
    const dz = this.z1 - v.z;
    const l = Math.sqrt(dx * dx + dz * dz);
    const n = Math.min(MOST >> 1, Math.ceil(l / step));
    this.x0 = v.x;
    this.z0 = v.z;
    this.h0 = this.h1;
    this.s0 = 0;
    for (let i = 1; i <= n && this.gone < this.far; i++) {
      const k = i / n;
      this.gone = l * k;
      this.x1 = v.x + dx * k;
      this.z1 = v.z + dz * k;
      this.s1 = this.gone / this.far;
      this.add();
    }
    this.ask = at;
  }

  /** Along the road from `ask`, to the end of what is shown or of the course. */
  private onward(v: HoloView, step: number): void {
    const along = v.roadAlong;
    const total = along[along.length - 1];
    if (!v.roadLoop && this.ask < 0) this.ask = 0;
    let left = this.far - this.gone;
    const most = v.roadLoop ? total - BEHIND * 2 : total - this.ask;
    if (most < left) left = most;
    this.wrap(v);
    this.seek(v);
    this.point(v);
    this.x0 = this.x1;
    this.z0 = this.z1;
    this.h0 = this.h1;
    this.s0 = this.gone / this.far;
    for (let guard = 0; guard < MOST && left > 0.01; guard++) {
      // To the next whole step, or to the corner before it where the road's own pieces are long enough for one to show (and to the last one, where it begins again).
      let d = step - (this.ask % step);
      if (d < 0.01) d += step;
      const corner = along[this.piece + 1] - this.ask;
      if (corner > 0.01 && corner < d && (along[this.piece + 1] - along[this.piece] > step || along[this.piece + 1] >= total)) d = corner;
      if (d > left) d = left;
      left -= d;
      this.gone += d;
      this.ask += d;
      this.wrap(v);
      this.seek(v);
      this.point(v);
      this.s1 = this.gone / this.far;
      this.add();
    }
  }

  /** `ask` brought onto the course, where it goes round. */
  private wrap(v: HoloView): void {
    if (!v.roadLoop) return;
    const total = v.roadAlong[v.roadAlong.length - 1];
    if (this.ask < 0) this.ask += total;
    else if (this.ask >= total - 0.005) this.ask = this.ask > total ? this.ask - total : 0;
  }

  /** The piece that holds `ask`: the one it was last on or one after it, or looked for from the first. */
  private seek(v: HoloView): void {
    const along = v.roadAlong;
    const last = along.length - 2;
    let i = this.piece;
    if (i > last || along[i] > this.ask) i = 0;
    while (i < last && along[i + 1] <= this.ask) i++;
    this.piece = i;
  }

  /** The place `ask` metres along, as this stop. */
  private point(v: HoloView): void {
    const i = this.piece;
    const along = v.roadAlong;
    const road = v.road;
    const a = i * ROAD_STRIDE;
    const b = (i + 1 < v.roadN ? i + 1 : 0) * ROAD_STRIDE;
    const l = along[i + 1] - along[i];
    let k = 0;
    if (l > 0) k = (this.ask - along[i]) / l;
    if (k < 0) k = 0;
    else if (k > 1) k = 1;
    this.x1 = road[a] + (road[b] - road[a]) * k;
    this.z1 = road[a + 1] + (road[b + 1] - road[a + 1]) * k;
    this.h1 = road[a + 2] + (road[b + 2] - road[a + 2]) * k;
  }

  /** Where on a drawn road you are: the nearest of it between the last gate and the next, into `at`. */
  private find(v: HoloView): void {
    const along = v.roadAlong;
    const many = along.length - 1;
    const total = along[many];
    const gates = v.roadGates;
    const next = v.roadNext;
    const road = v.road;
    let from = 0;
    let to = total;
    if (next >= 0 && next < gates.length) {
      to = gates[next];
      if (next > 0) from = gates[next - 1];
      else if (v.roadLoop) from = gates[gates.length - 1];
    }
    if (to <= from) to += total;
    // A gate crossed, or another course: you are where the last of them stands. (Over the finish there is no next, and you go on from where you were.)
    if (this.of !== road || this.gate !== next) {
      if (this.of !== road || next >= 0) this.at = from;
      this.of = road;
      this.gate = next;
    }
    let was = this.at;
    if (was < from) was += total;
    this.ask = from;
    this.wrap(v);
    this.seek(v);
    let i = this.piece;
    let begin = from - (this.ask - along[i]);
    let best = 1e18;
    let found = from;
    for (let n = 0; n <= many && begin < to; n++) {
      const a = i * ROAD_STRIDE;
      const b = (i + 1 < v.roadN ? i + 1 : 0) * ROAD_STRIDE;
      const l = along[i + 1] - along[i];
      if (l > 0) {
        const dx = road[b] - road[a];
        const dz = road[b + 1] - road[a + 1];
        let k = ((v.x - road[a]) * dx + (v.z - road[a + 1]) * dz) / (l * l);
        const lo = (from - begin) / l;
        const hi = (to - begin) / l;
        if (k < 0) k = 0;
        if (k < lo) k = lo;
        if (k > 1) k = 1;
        if (k > hi) k = hi;
        const px = road[a] + dx * k - v.x;
        const pz = road[a + 1] + dz * k - v.z;
        const here = begin + l * k;
        const cost = Math.sqrt(px * px + pz * pz) + Math.abs(here - was) * STAY;
        if (cost < best) {
          best = cost;
          found = here;
        }
      }
      begin += l;
      i++;
      if (i >= many) {
        if (!v.roadLoop) break;
        i = 0;
      }
    }
    this.at = found;
  }

  /** The stretch from the last stop to this one onto the plate, cut at its rim; then this stop is the last. */
  private add(): void {
    const { x0: ax, z0: az, x1: bx, z1: bz, sin, cos, reach } = this;
    // (Where each is on the plate, as the display's own `place` has it.)
    const cx = ((az - this.z) * sin - (ax - this.x) * cos) / reach;
    const cz = ((ax - this.x) * sin + (az - this.z) * cos) / reach - this.off;
    const dx = ((bz - az) * sin - (bx - ax) * cos) / reach;
    const dz = ((bx - ax) * sin + (bz - az) * cos) / reach;
    const q = dx * dx + dz * dz;
    const half = cx * dx + cz * dz;
    const disc = half * half - q * (cx * cx + cz * cz - RIM * RIM);
    if (q > 1e-12 && disc > 0 && this.n < MOST) {
      const root = Math.sqrt(disc);
      let a = (-half - root) / q;
      let b = (-half + root) / q;
      if (a < 0) a = 0;
      if (b > 1) b = 1;
      if (a < b) {
        const r = this.rows;
        const o = this.n * STRETCH;
        r[o] = cx + dx * a;
        r[o + 1] = cz + dz * a;
        r[o + 2] = cx + dx * b;
        r[o + 3] = cz + dz * b;
        r[o + 4] = ax + (bx - ax) * a;
        r[o + 5] = az + (bz - az) * a;
        r[o + 6] = ax + (bx - ax) * b;
        r[o + 7] = az + (bz - az) * b;
        r[o + 8] = this.s0 + (this.s1 - this.s0) * a;
        r[o + 9] = this.s0 + (this.s1 - this.s0) * b;
        r[o + 10] = this.h0 + (this.h1 - this.h0) * a;
        r[o + 11] = this.h0 + (this.h1 - this.h0) * b;
        this.n++;
      }
    }
    this.x0 = bx;
    this.z0 = bz;
    this.h0 = this.h1;
    this.s0 = this.s1;
  }
}
