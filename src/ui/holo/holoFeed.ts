// What the game's own records become on the way into the hologram display's (`holoView.ts`): a world's outlines and services
// turned into the game's frame once, a race's course as one line, which sight goes with what is held, and the few words it
// says that nothing else already has. None of it runs in a frame.
//
// Pure: no page, no three. Rule for this file (node runs it with type stripping): every value import with its `.ts`.
import { rawToGameX, rawToGameZ } from '../../story/waypoints.ts';
import { SCOPE_DISRUPTOR, SCOPE_DOT, SCOPE_LONG, SCOPE_NONE, SCOPE_RIFLE, SIGHT_SCATTER, PLACE_BANK, PLACE_OTHER, PLACE_PORT, PLACE_STRIDE, ROAD_STRIDE, SIGHT_CARBINE, SIGHT_FORCE, SIGHT_HEAVY, SIGHT_NONE, SIGHT_PISTOL, SIGHT_RIFLE, type HoloView } from './holoView.ts';

type Shape = { kind: 'circle'; c: readonly [number, number]; r: number } | { kind: 'rect'; min: readonly [number, number]; max: readonly [number, number] } | { kind: 'poly'; pts: readonly (readonly [number, number])[] };

/** A city's outline out of its shape in the map's raw frame: a closed line of x, z pairs in the game's. */
export function outlinePoints(shape: Shape, cx: number, cz: number): Float64Array {
  let p: (readonly [number, number])[];
  if (shape.kind === 'circle') {
    p = Array.from({ length: 48 }, (_, i) => [shape.c[0] + Math.cos((i / 48) * Math.PI * 2) * shape.r, shape.c[1] + Math.sin((i / 48) * Math.PI * 2) * shape.r] as const);
  } else if (shape.kind === 'rect') {
    const [x0, z0] = shape.min;
    const [x1, z1] = shape.max;
    p = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  } else p = [...shape.pts];
  // A long side is cut up, so that the part of it on the map shows when its ends are off it.
  const out: number[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const n = Math.max(1, Math.min(64, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 25)));
    for (let k = 0; k < n; k++) out.push(rawToGameX(cx, a[0] + ((b[0] - a[0]) * k) / n), rawToGameZ(cz, a[1] + ((b[1] - a[1]) * k) / n));
  }
  return Float64Array.from(out);
}

/** The game's own services in the game's frame, each with the mark it has on the map. */
export function servicePlaces(rows: readonly { kind: string; x: number; z: number }[], cx: number, cz: number): Float64Array {
  const out = new Float64Array(rows.length * PLACE_STRIDE);
  rows.forEach((r, i) => {
    out[i * PLACE_STRIDE] = rawToGameX(cx, r.x);
    out[i * PLACE_STRIDE + 1] = rawToGameZ(cz, r.z);
    out[i * PLACE_STRIDE + 2] = r.kind.includes('bank') ? PLACE_BANK : r.kind.includes('port') ? PLACE_PORT : PLACE_OTHER;
  });
  return out;
}

type Leg = { ax: number; az: number; bx: number; bz: number; half: number; path?: number };

/**
 * A course as one line down its middle, out of its legs in order (`courseLegs`): x, z and half its width at each. One that goes
 * round ends where it begins, and the way from the grid to its first gate is no part of it; any other has its own end too.
 */
export function roadOf(legs: readonly Leg[], loop = false): Float64Array {
  // The main road alone: a shortcut is another path, and a line that jumped to it would cross the map.
  const all = legs.filter((l) => !l.path);
  const main = loop && all.length > 2 && all[0].path === undefined ? all.slice(1) : all;
  const end = main[main.length - 1];
  const out = new Float64Array((main.length + (end && !loop ? 1 : 0)) * ROAD_STRIDE);
  main.forEach((l, i) => {
    out[i * ROAD_STRIDE] = l.ax;
    out[i * ROAD_STRIDE + 1] = l.az;
    out[i * ROAD_STRIDE + 2] = l.half;
  });
  if (end && !loop) out.set([end.bx, end.bz, end.half], main.length * ROAD_STRIDE);
  return out;
}

/** How far along a course each of its points is, in metres, and then the whole of it, back to its first point where it goes round. */
export function roadAlong(road: Float64Array, loop: boolean): Float64Array {
  const n = road.length / ROAD_STRIDE;
  const out = new Float64Array(Math.max(1, loop ? n + 1 : n));
  for (let i = 1; i < out.length; i++) {
    const a = (i - 1) * ROAD_STRIDE;
    const b = (i % n) * ROAD_STRIDE;
    out[i] = out[i - 1] + Math.hypot(road[b] - road[a], road[b + 1] - road[a + 1]);
  }
  return out;
}

/** How far along a course each gate stands, in their order: the nearest of it after the gate before, and of two as near the sooner. */
export function gatesAlong(road: Float64Array, along: Float64Array, loop: boolean, gates: readonly { x: number; z: number }[]): Float64Array {
  const n = road.length / ROAD_STRIDE;
  const total = along[along.length - 1];
  const out = new Float64Array(gates.length);
  let was = 0;
  gates.forEach((g, k) => {
    let best = Infinity;
    for (let i = 0; i + 1 < along.length; i++) {
      const a = i * ROAD_STRIDE;
      const b = ((i + 1) % n) * ROAD_STRIDE;
      const dx = road[b] - road[a];
      const dz = road[b + 1] - road[a + 1];
      const l2 = dx * dx + dz * dz;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((g.x - road[a]) * dx + (g.z - road[a + 1]) * dz) / l2)) : 0;
      const at = along[i] + (along[i + 1] - along[i]) * u;
      let on = k ? at - was : 0;
      if (on < 0) on = loop ? on + total : Infinity;
      const cost = Math.hypot(road[a] + dx * u - g.x, road[a + 1] + dz * u - g.z) + on * 0.02;
      if (cost < best) {
        best = cost;
        out[k] = at;
      }
    }
    was = out[k];
  });
  return out;
}

/** A course into the record, as it starts: its line, how far along everything on it is, and whether its road was drawn or is only its gates. */
export function courseInto(v: HoloView, legs: readonly Leg[], loop: boolean, gates: readonly { x: number; z: number }[]): void {
  v.road = roadOf(legs, loop);
  v.roadN = v.road.length / ROAD_STRIDE;
  v.roadLoop = loop;
  v.roadAlong = roadAlong(v.road, loop);
  v.roadGates = gatesAlong(v.road, v.roadAlong, loop, gates);
  v.roadDrawn = legs.some((l) => l.path !== undefined);
  v.roadNext = gates.length ? 0 : -1;
}

/** Which sight goes with what the hands hold: the class of the gun in them, or the Force's two curves for a blade or nothing. */
export function sightFor(gun: string, crosshair: boolean): number {
  switch (gun) {
    case 'pistol':
      return SIGHT_PISTOL;
    case 'carbine':
      return SIGHT_CARBINE;
    case 'rifle':
      return SIGHT_RIFLE;
    case 'heavy':
      return SIGHT_HEAVY;
    default:
      return crosshair ? SIGHT_FORCE : SIGHT_NONE;
  }
}

/**
 * What a gun says of itself to the display, where the kit's guns keep any of it (`Kit.sight`, which the new gun rules add; no
 * kit here has it yet and the display does without). `open` is how far a shot may stray as a share of half the screen's
 * height; `heat` 0 to 1; `vent` the share of a cooling done, -1 when there is none, and the stretch of it (`from`, `to`) a
 * press ends it in; `rounds` of `most`, which is nought for a gun that heats; `load` the share of a reload done, or -1.
 */
export interface GunReading {
  open: number;
  heat: number;
  vent: number;
  from: number;
  to: number;
  rounds: number;
  most: number;
  load: number;
  /** Which sight it wears by how it fires, what it is looked through and the rest of its scope (`GunSight`); absent, by its class alone. */
  look?: string;
  scope?: string;
  aimed?: boolean;
  up?: boolean;
  zoom?: number;
  breath?: number;
  drop?: number;
}

const SCOPES: Readonly<Record<string, number>> = { dot: SCOPE_DOT, rifle: SCOPE_RIFLE, long: SCOPE_LONG, disruptor: SCOPE_DISRUPTOR };
const LOOKS: Readonly<Record<string, number>> = { pistol: SIGHT_PISTOL, carbine: SIGHT_CARBINE, rifle: SIGHT_RIFLE, scatter: SIGHT_SCATTER, heavy: SIGHT_HEAVY };

/** That reading into the record, and NaN for whatever there is none of. */
export function gunReading(v: HoloView, g: GunReading | null, steady: number, height: number): void {
  // (Written first and then written over: chosen between, each is a number made.)
  v.spread = steady;
  v.heat = v.vent = v.ventFrom = v.ventTo = v.rounds = v.roundsMost = v.reload = Number.NaN;
  if (g) {
    v.spread = Math.min(0.3, g.open) * 0.5 * height;
    v.ventFrom = g.from;
    v.ventTo = g.to;
    if (g.vent >= 0) v.vent = g.vent;
    if (g.load >= 0) v.reload = g.load;
    if (g.most > 0) {
      v.rounds = g.rounds;
      v.roundsMost = g.most;
    } else v.heat = g.heat;
  }
  if (g?.look) v.sight = LOOKS[g.look] ?? v.sight;
  v.scope = (g?.scope && SCOPES[g.scope]) || SCOPE_NONE;
  v.scoped = g?.up === true;
  // (How much closer it sees as it is held now: not at all from the hip, whatever it would aimed.)
  v.zoom = 1;
  if (g?.zoom && g.aimed !== false) v.zoom = g.zoom;
  v.breathHeld = g?.breath ?? 1;
  v.drop = g?.drop ?? 0;
}

/** The keys a scope is worked by, in words: the wheel where it has more than one step, and the breath's own key where there is one. */
export function scopeWords(steps: number, hold: string): string {
  const closer = steps > 1 ? 'Wheel: closer or back' : '';
  const breath = hold ? `Hold ${hold}: hold your breath` : '';
  return closer && breath ? `${closer}   ·   ${breath}` : closer || breath;
}

/** A saber's stance in words. */
export function styleWords(style: string): string {
  return style ? `${style[0].toUpperCase()}${style.slice(1)} style` : '';
}

/** What a class of thing is called when the thing itself has no name. */
export function classWords(cls: string): string {
  switch (cls) {
    case '':
      return '';
    case 'sword1h':
    case 'sword2h':
      return 'Sword';
    case 'lightsaber':
    case 'lightsaber2h':
      return 'Lightsaber';
    case 'lightsaberStaff':
      return 'Double-bladed lightsaber';
    case 'heavy':
      return 'Heavy weapon';
    default:
      return cls[0].toUpperCase() + cls.slice(1);
  }
}

/** The wings in a word, in the order the flight display numbers them, and the race drive's states in the order it does. */
export const WING_STATE = ['', 'Wings closed', 'Wings opening', 'Wings open', 'Wings waiting for room'] as const;
export const RACE_STATE = ['', '', 'Boost ready', 'Overheated', 'Repairing', 'Engine out'] as const;
/** Which of the race drive's are a warning, and so stay up. */
export const RACE_BAD = [false, false, false, true, false, true] as const;
