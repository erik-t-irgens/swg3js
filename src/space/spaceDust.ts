// The thin dust of a space zone, which the sun's rays show in: where it hangs, how thick it is where the eye is, and what colour.
//
// It hangs in the zone's nebulae, round its stations and what else is built there, and in its fields of rocks, each as far out as a share of
// its own size. Open space has none, and there nothing is worked and nothing drawn. Where several lie over one another, as a zone's nebulae
// do by the dozen, the thickest counts and they do not add up. It is told once a frame at the eye, for all the air a ray crosses before the
// shadow maps end is some hundreds of metres long: so the rays come up as one flies in and go out as one leaves, by the way flown, and no zone's
// count of nebulae costs the card anything.
//
// The dust sends on light and takes none: nothing behind it is dimmed, so no star goes out.
//
// Pure: no three, no DOM. The rays themselves are worked on the card (`src/sky/air/spaceRays.ts`).
import { landmarksOf, type SpacePack } from './spaceData.ts';

/** The three dusts a zone has, in the order they are kept. */
export const DUSTS = ['nebulae', 'stations', 'fields'] as const;
export type DustKind = (typeof DUSTS)[number];

/** The numbers, all of them read each frame. The first two are the Graphics page's. */
export const SPACE_RAYS = {
  on: true,
  strength: 1,
  /** How much of each dust there is: 1 as it starts. */
  much: { nebulae: 1, stations: 1, fields: 1 } as Record<DustKind, number>,
  /** How far from its middle each ends, in its own radius: it is whole to `WHOLE` of that and thins from there out. */
  ends: { nebulae: 0.95, stations: 2.6, fields: 2 } as Record<DustKind, number>,
  /** Dust everywhere besides, as a share of a station's: none. As a station's it shows only where shade stands about, so with nothing near space is black with it too. */
  everywhere: 0,
  /**
   * How far the dust throws the light on forward: at 0 as much every way, near 1 nearly all of it straight on, so that one sees it looking toward
   * the sun and hardly at all with it behind. High, as fine dust's is: a ray lies before a sun and does not lift the black about it.
   */
  forward: 0.88,
  /**
   * How pale the dust that is no nebula's sends the sun's light on: 0 in the sun's own colour, 1 white, as bright either way. A warm light spread thin over a
   * black sky is seen as brown, and the sun it comes from is drawn white; so most of its colour is left out and a breath of it stays.
   */
  pale: 0.7,
  /** How much of the light inside a nebula stands with no shade about: a nebula is seen to be full of something, and round a station only its rays are. */
  open: 0.35,
  /**
   * How far the sun's shadows reach from the eye in a zone while Space rays are on, metres, and how far toward the sun they look for what throws one. A
   * ray ends where the shadows do, so the reach is as long as a station is broad, and the way to the sun as long as the biggest of them.
   */
  reach: 700,
  toward: 1500,
};

/** The haze the dust is as thick as where it is whole, a km, at a strength of 1. */
export const DUST_HAZE = 0.0375;
/** How far out each dust is whole, a share of where it ends. */
export const WHOLE: Readonly<Record<DustKind, number>> = { nebulae: 0.35 / 0.95, stations: 1 / 2.6, fields: 1 / 2 };
/** The colour of the dust that is no nebula's: a little warmer than white, as rock's is. */
export const DUST_TINT = [1, 0.97, 0.92] as const;
/** How far a nebula's own colour is taken toward white: its cloud is thick there and the dust before it is not. */
export const DUST_PALE = 0.2;
/**
 * Seconds the dust takes from none to whole, however fast one flies through its edge: at a fighter's speed the edge of a small field is crossed in less.
 * Slower than that the way flown says it all; and in a zone just come to it stands at once, behind the loading screen or the jump's tunnel.
 */
export const DUST_EASE_S = 0.6;
/** Less of the dust than this is none: a share of its light that no eye finds, and nothing is worked for it. */
export const DUST_LEAST = 1 / 512;

/** Numbers a place of dust takes: its two ends (one twice where it is a ball), its radius, which dust it is and its colour. */
const STRIDE = 11;

/** Each number's range, for the console and the sliders alike. */
export const SPACE_RAYS_RANGES = {
  much: [0, 3],
  ends: [0.2, 6],
  everywhere: [0, 1],
  forward: [0, 0.95],
  pale: [0, 1],
  open: [0, 1],
  reach: [100, 1500],
  toward: [150, 3000],
} as const;

export class SpaceDust {
  /** The zone's places of dust, `STRIDE` numbers each, in the game's own frame. */
  private places = new Float64Array(0);
  private count = 0;
  /**
   * What there is where the eye is, after the last step: how thick (0 to 1 and as far over as a dust is turned up), its colour, and how deep in a nebula
   * one is. The wanted ones first, then those that stand, which go to them at `DUST_EASE_S`' pace: [thick, red, green, blue, deep] twice.
   */
  readonly now = new Float64Array(10);
  /** Seconds since the last step, laid down by whoever counts them. */
  readonly time = new Float64Array(1);
  /** 1 as a zone is come to with nothing seen of the way: the dust stands at once as it is there. */
  private fresh = true;

  /** The dust of a zone, or of none: the next step stands at once at what is there. */
  lay(pack: Pick<SpacePack, 'nebulae' | 'stations' | 'scenery' | 'fields'> | null): void {
    const out: number[] = [];
    const put = (a: readonly number[], b: readonly number[], radius: number, kind: DustKind, tint: readonly number[]): void => void out.push(a[0], a[1], a[2], b[0], b[1], b[2], radius, DUSTS.indexOf(kind), tint[0], tint[1], tint[2]);
    if (pack) {
      for (const n of pack.nebulae ?? []) {
        // The table's colour is alpha first.
        const tint = [1, 2, 3].map((i) => n.facing.colour[i] + (1 - n.facing.colour[i]) * DUST_PALE);
        put(n.at, n.at, n.radius, 'nebulae', tint);
      }
      for (const s of landmarksOf(pack)) put(s.at, s.at, s.radius, 'stations', DUST_TINT);
      for (const f of pack.fields ?? []) {
        // A field along a line is strewn along each straight of it (`space.mjs`), so its dust lies along each too.
        if (f.spline.length < 2) put(f.spline[0] ?? f.at, f.spline[0] ?? f.at, f.radius, 'fields', DUST_TINT);
        else for (let i = 1; i < f.spline.length; i++) put(f.spline[i - 1], f.spline[i], f.radius, 'fields', DUST_TINT);
      }
    }
    this.places = Float64Array.from(out);
    this.count = out.length / STRIDE;
    this.fresh = true;
  }

  /** How many places of dust the zone has. */
  get size(): number {
    return this.count;
  }

  /** One frame: the dust at the camera whose world matrix this is, and what stands gone toward it. Answers whether there is any. Makes nothing. */
  step(eye: ArrayLike<number>): boolean {
    const P = this.places;
    const N = this.now;
    const S = SPACE_RAYS;
    const x = eye[12];
    const y = eye[13];
    const z = eye[14];
    let gas = 0;
    let deep = 0;
    let red = 0;
    let green = 0;
    let blue = 0;
    let rest = S.everywhere;
    for (let i = 0; i < this.count; i++) {
      const o = i * STRIDE;
      const kind = P[o + 7];
      const much = kind === 0 ? S.much.nebulae : kind === 1 ? S.much.stations : S.much.fields;
      if (!(much > 0)) continue;
      const end = P[o + 6] * (kind === 0 ? S.ends.nebulae : kind === 1 ? S.ends.stations : S.ends.fields);
      // How far off the straight from its one end to its other.
      const ax = P[o + 3] - P[o];
      const ay = P[o + 4] - P[o + 1];
      const az = P[o + 5] - P[o + 2];
      let dx = x - P[o];
      let dy = y - P[o + 1];
      let dz = z - P[o + 2];
      const long = ax * ax + ay * ay + az * az;
      if (long > 0) {
        let f = (dx * ax + dy * ay + dz * az) / long;
        f = f < 0 ? 0 : f > 1 ? 1 : f;
        dx -= ax * f;
        dy -= ay * f;
        dz -= az * f;
      }
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= end * end) continue;
      const whole = end * (kind === 0 ? WHOLE.nebulae : kind === 1 ? WHOLE.stations : WHOLE.fields);
      let s = (end - Math.sqrt(d2)) / (end - whole);
      s = s < 1 ? s * s * (3 - 2 * s) : 1;
      if (kind === 0) {
        // Every nebula one is in gives its colour, as much as one is in it.
        gas += s;
        red += P[o + 8] * s;
        green += P[o + 9] * s;
        blue += P[o + 10] * s;
        if (s > deep) deep = s;
      } else if (s * much > rest) rest = s * much;
    }
    const cloud = deep * S.much.nebulae;
    const thick = cloud > rest ? cloud : rest;
    // In a nebula its own colour is the dust's, a station's and the rocks' with it, the more the deeper in.
    const other = rest * (1 - deep);
    const share = cloud + other > 0 ? cloud / (cloud + other) : 0;
    const by = gas > 0 ? share / gas : 0;
    N[0] = thick;
    N[1] = thick * (red * by + DUST_TINT[0] * (1 - share));
    N[2] = thick * (green * by + DUST_TINT[1] * (1 - share));
    N[3] = thick * (blue * by + DUST_TINT[2] * (1 - share));
    N[4] = deep;
    const most = this.fresh ? Infinity : this.time[0] / DUST_EASE_S;
    this.fresh = false;
    this.time[0] = 0;
    for (let i = 0; i < 5; i++) {
      const gap = N[i] - N[5 + i];
      N[5 + i] = gap > most ? N[5 + i] + most : gap < -most ? N[5 + i] - most : N[i];
    }
    return N[5] > DUST_LEAST;
  }

  /** Which places lie nearest the eye, for the console. */
  near(eye: { x: number; y: number; z: number }, most = 4): { what: DustKind; metresToEdge: number; radius: number }[] {
    const out: { what: DustKind; metresToEdge: number; radius: number }[] = [];
    const P = this.places;
    for (let i = 0; i < this.count; i++) {
      const o = i * STRIDE;
      const what = DUSTS[P[o + 7]];
      const a = [P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]];
      const d = [eye.x - P[o], eye.y - P[o + 1], eye.z - P[o + 2]];
      const long = a[0] ** 2 + a[1] ** 2 + a[2] ** 2;
      const f = long > 0 ? Math.min(Math.max((d[0] * a[0] + d[1] * a[1] + d[2] * a[2]) / long, 0), 1) : 0;
      out.push({ what, metresToEdge: Math.round(Math.hypot(d[0] - a[0] * f, d[1] - a[1] * f, d[2] - a[2] * f) - P[o + 6] * SPACE_RAYS.ends[what]), radius: Math.round(P[o + 6]) });
    }
    return out.sort((a, b) => a.metresToEdge - b.metresToEdge).slice(0, most);
  }
}

/** The range of a number of `SPACE_RAYS`, or null where there is none by that name. */
export function spaceRaysRange(path: string): readonly [number, number] | null {
  const [head, kind] = path.split('.');
  if (!Object.hasOwn(SPACE_RAYS_RANGES, head)) return null;
  if ((head === 'much' || head === 'ends') !== (DUSTS as readonly string[]).includes(kind)) return null;
  return SPACE_RAYS_RANGES[head as keyof typeof SPACE_RAYS_RANGES];
}

/** One number by its path. */
export function spaceRaysAt(path: string): number {
  const [head, kind] = path.split('.');
  const v = (SPACE_RAYS as unknown as Record<string, unknown>)[head];
  return kind === undefined ? (v as number) : (v as Record<string, number>)[kind];
}

/**
 * The console's line (`__debug.spaceRays({ much: { stations: 1.5 }, reach: 900 })`) and the sliders': each number held to its range. Answers words
 * for what was held or refused. The switch and the strength are the Graphics page's.
 */
export function tuneSpaceRays(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  const put = (path: string, v: unknown): void => {
    const r = spaceRaysRange(path);
    if (r === null) {
      said.push(`no number '${path}' here: it knows much and ends (each { ${DUSTS.join(', ')} }), everywhere, forward, pale, open, reach and toward (the switch and the strength are the Graphics page's)`);
      return;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`${path}: ${String(v)} is not a number`);
      return;
    }
    const held = Math.min(r[1], Math.max(r[0], v));
    if (held !== v) said.push(`${path}: held to ${held} (${r[0]} to ${r[1]})`);
    const [head, kind] = path.split('.');
    if (kind === undefined) (SPACE_RAYS as unknown as Record<string, number>)[head] = held;
    else (SPACE_RAYS as unknown as Record<string, Record<string, number>>)[head][kind] = held;
  };
  for (const [k, v] of Object.entries(o)) {
    if ((k === 'much' || k === 'ends') && v && typeof v === 'object') for (const [kind, n] of Object.entries(v as Record<string, unknown>)) put(`${k}.${kind}`, n);
    else put(k, v);
  }
  return said;
}
