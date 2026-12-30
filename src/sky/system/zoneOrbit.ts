// A space zone in true orbit (`zoneWays.js`' third way): the zone hangs at a height above a place of its world, and turns with
// that place as a craft in a day-long orbit does. Everything in its sky is the star system's, where it really is at that moment.
// The space body viewer and the game make and step the same record here, so a body hangs in one where it hangs in the other.
//
// **Where the zone is.** The world turns, and the zone with it, so from the zone the world stands still and everything else goes
// round once a day, as from the ground. The zone's place is therefore one fixed way in the sky of the world's play area, and
// that sky, worked out by the very code that draws it from the ground (`skyMotion.ts`), is all that is asked each frame: the
// play area's hour is the zone's hour, whatever place the zone was moved to. What the ground's sky draws, it draws from the eye
// on the surface; the zone stands `offset` from there, and every body is seen along its own way less that. At a height of
// nought over the play area the offset is nought, and the zone's sky is the ground's.
//
// **Then one turn for the whole sky**, the sun, the stars and the world together: first the place's own west, up and north, then
// the owner's lean and facing. Nothing is turned apart from the rest.
//
// A step allocates nothing: kept arrays, numbers in fields and locals, and none handed across a call that is not built in.

import { BELT_STRIDE, beltsInto } from './beltSky.ts';
import type { PoseModel, PoseState } from './bodyPose.ts';
import { AU_KM, HELD_AT } from './skyShade.ts';
import type { SkyMotion } from './skyMotion.ts';
import { makeSkyState, realDays, skyAtNext } from './system.js';
import { cleanAir } from '../look/airProfile.js';
import { skyDirection, yawPitchOf } from './places.js';
import {
  ORBIT_RANGE,
  ORBIT_START,
  OWN_RANGE,
  PER_AU,
  SYSTEM_FROM,
  brightStart,
  lightWay,
  ownKeyOf,
  pairsOf,
  planetOfWorld,
  turnWay,
  zoneBeltKit,
  type OrbitNumbers,
  type OwnNumbers,
  type Way,
  type ZoneBelts,
  type ZoneBody,
  type ZonePlace,
  type ZoneRow,
  type ZoneWay,
} from './zoneWays.js';

const DEG = Math.PI / 180;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------- the numbers of a height

/** How long a craft just over the ground of a world as dense as the earth takes to go round it, hours: half the root of three pi over G and that density. */
const GRAZING_HOURS = 1.4067;
/** The height (the world's own radii above its ground) at which going round takes the world's own day, for a world as dense as the earth. */
export function trueHeight(dayHours: number): number {
  return dayHours > 0 ? Math.max(0, (dayHours / GRAZING_HOURS) ** (2 / 3) - 1) : 1;
}
/** How wide the world stands in the sky (degrees) from a height. */
export const widthAt = (height: number): number => (2 * Math.asin(1 / (1 + Math.max(0, height)))) / DEG;
/** The height from which it stands that wide. */
export const heightOfWidth = (deg: number): number => 1 / Math.sin((clamp(deg, 0.5, 179) * DEG) / 2) - 1;

/**
 * The widest half angle the world's picture is drawn over. The game draws a body on a flat card, whose far edge runs away as it
 * nears a quarter turn; at 70 degrees its picture is some two and a half times softer than the screen, and past that it is gone.
 */
const WIDEST_HALF_DEG = 70;
/** A little room round the picture's edge, for the air's faint top and the card's own border. */
const ROOM = 1.05;

type LookLike = { kind?: string; adjust?: Record<string, unknown>; air?: Record<string, unknown> | null; layers?: Record<string, Record<string, unknown>>; generated?: Record<string, unknown> | null } | null | undefined;

/** How far a look reaches from the body's middle, in its radii: its air's top, its painted rim, its rings (`build.js`' `radius`, told before it is built). */
export function reachOf(look: LookLike): number {
  if (!look || look.kind === 'model') return 1;
  let reach = 1;
  const L = look.layers ?? {};
  if (look.kind === 'sphere' && look.air?.mode === 'scattered' && L.surface?.on !== false) {
    const a = cleanAir(look.air) as Record<string, number>;
    reach = Math.max(reach, (1 + a.thicknessKm / a.radiusKm) * 1.002);
  } else if (L.atmosphere?.on && look.air?.mode !== 'none') reach = Math.max(reach, L.atmosphere.form === 'rim' ? Number(L.atmosphere.height) || 1.035 : 1.3);
  if (L.rings?.on) reach = Math.max(reach, 2.6 * (Number(L.rings.scale) || 1));
  return reach;
}
/** The lowest a zone can hang over a world whose look reaches so far, in its radii above the ground. */
export const lowestHeight = (reach: number): number => (Math.max(1, reach) * ROOM) / Math.sin(WIDEST_HALF_DEG * DEG) - 1;

/** The height a zone hangs at: the owner's, else the true one, never lower than the look allows. */
export function heightOf(orbit: OrbitNumbers | null | undefined, dayHours: number, lowest: number): number {
  return clamp(orbit?.height ?? trueHeight(dayHours), Math.max(ORBIT_RANGE.height[0], lowest), ORBIT_RANGE.height[1]);
}

// ---------------------------------------------------------------- the place and the turn

/** The latitude and longitude (degrees) a zone hangs over: the play area's, moved by the record's. */
export function placeUnder(lat: number, lon: number, orbit: OrbitNumbers | null | undefined): { lat: number; lon: number } {
  const at = lon + (orbit?.east ?? 0);
  return { lat: clamp(lat + (orbit?.north ?? 0), -90, 90), lon: ((((at + 180) % 360) + 360) % 360) - 180 };
}

/**
 * The way straight up over the zone's place, in the sky of the play area (`up`), and the turn from that sky into the zone's
 * (`turn`, nine numbers row after row). The ground's sky has +X west, +Y up and +Z north; the zone's is the same at its own
 * place, then leaned about the west and east line and faced about the upright, so with a lean the world comes up out of the
 * straight below, its north upward, toward the yaw `facing` less a half turn.
 */
export function placeTurn(latDeg: number, orbit: OrbitNumbers | null | undefined): { up: Way; turn: Float64Array } {
  const east = orbit?.east ?? 0;
  const north = orbit?.north ?? 0;
  let west: Way = { x: 1, y: 0, z: 0 };
  let up: Way = { x: 0, y: 1, z: 0 };
  let nor: Way = { x: 0, y: 0, z: 1 };
  if (east !== 0 || north !== 0) {
    const a = latDeg * DEG;
    const b = clamp(latDeg + north, -90, 90) * DEG;
    const d = east * DEG;
    // the world's axis, and the way out through its equator on the play area's own meridian; east there is -X
    const P: Way = { x: 0, y: Math.sin(a), z: Math.cos(a) };
    const E: Way = { x: 0, y: Math.cos(a), z: -Math.sin(a) };
    const out: Way = { x: -Math.sin(d), y: Math.cos(d) * E.y, z: Math.cos(d) * E.z };
    west = { x: Math.cos(d), y: Math.sin(d) * E.y, z: Math.sin(d) * E.z };
    const c = Math.cos(b);
    const s = Math.sin(b);
    up = { x: c * out.x + s * P.x, y: c * out.y + s * P.y, z: c * out.z + s * P.z };
    nor = { x: c * P.x - s * out.x, y: c * P.y - s * out.y, z: c * P.z - s * out.z };
  }
  const lean = (orbit?.lean ?? 0) * DEG;
  const face = (orbit?.facing ?? 0) * DEG;
  const cl = Math.cos(lean);
  const sl = Math.sin(lean);
  const cf = Math.cos(face);
  const sf = Math.sin(face);
  // leaned: up' = c up + s north, north' = c north - s up; then faced about the upright
  const ly = { x: cl * up.x + sl * nor.x, y: cl * up.y + sl * nor.y, z: cl * up.z + sl * nor.z };
  const lz = { x: cl * nor.x - sl * up.x, y: cl * nor.y - sl * up.y, z: cl * nor.z - sl * up.z };
  const turn = Float64Array.of(
    cf * west.x - sf * lz.x, cf * west.y - sf * lz.y, cf * west.z - sf * lz.z,
    ly.x, ly.y, ly.z,
    sf * west.x + cf * lz.x, sf * west.y + cf * lz.y, sf * west.z + cf * lz.z,
  );
  return { up, turn };
}

const halfTurn = (deg: number): number => ((((deg + 180) % 360) + 360) % 360) - 180;
/** The yaw and pitch the world stands at for a lean and a facing (`places.js`' yaw and pitch). */
export function worldStands(orbit: OrbitNumbers | null | undefined): { yaw: number; pitch: number } {
  const l = (orbit?.lean ?? 0) * DEG;
  const d = skyDirection(180 + (orbit?.facing ?? 0), -90);
  const flat = skyDirection(180 + (orbit?.facing ?? 0), 0);
  return yawPitchOf({ x: Math.sin(l) * flat.x, y: Math.cos(l) * d.y, z: Math.sin(l) * flat.z });
}
/** The lean and the facing that put the world at a yaw and a pitch. */
export function standWorldAt(yaw: number, pitch: number): { lean: number; facing: number } {
  return { lean: 90 + clamp(pitch, -90, 90), facing: halfTurn(yaw - 180) };
}

// ---------------------------------------------------------------- the record a zone is hung from

/** Every number a zone in true orbit is drawn from, rewritten in place by `orbitStep`. A row is a body: 0 the world. */
export interface ZoneOrbit {
  readonly motion: SkyMotion;
  readonly n: number;
  /** What hangs, each with its name, its look and its own numbers; a step writes where it stands in it too. */
  readonly rows: readonly ZoneRow[];
  /** The motion's item of each row; -1 the world, -2 a body the owner added. */
  readonly item: Int16Array;
  // ---- written by each step, after the place, the lean and the facing
  readonly dir: Float64Array;
  /** Degrees across. */
  readonly size: Float64Array;
  /** For the draw order alone. */
  readonly dist: Float64Array;
  /** The way from each body toward what lights it. */
  readonly light: Float64Array;
  /** Nine numbers a row: its look's x, its axis and its meridian as columns; its own turn and tilt are in it, its day's is not (an added one has its tilt and its turn instead, and none of this). */
  readonly pose: Float64Array;
  /** Its day's turn, 0 to 1 of a whole one, as `SkyMotion.spinTurn`. */
  readonly spinTurn: Float64Array;
  readonly suns: number;
  /** The way to the sun that lights the zone, then to the second. */
  readonly sun: Float64Array;
  /** The stars' frame, as `SkyMotion.celestial`, turned. */
  readonly celestial: Float64Array;
  /** What the world, its air and its moons let by of the sun's light, by colour, before `dark`; then of the second sun's. */
  readonly share: Float64Array;
  /** How much of the world's face the zone sees lit, 0 to 1. */
  readonly worldLit: Float64Array;
  // ---- fixed while the zone hangs
  /** The widest each row is ever drawn, degrees. */
  readonly largest: Float64Array;
  /** The play area's sky into the zone's, nine numbers row after row. */
  readonly turn: Float64Array;
  readonly height: number;
  readonly lowest: number;
  // ---- live
  /** What the sun's light on the bodies is multiplied by; ships and stations take none of it. */
  bright: number;
  /** How much of the light the shade takes, 0 to 1. */
  dark: number;
  /** Whether the moons can hide the sun too. */
  moons: boolean;
  /** What a step works from. */
  readonly work: OrbitWork;
}

/** The numbers a step works from, made once: nothing of it is anyone else's. */
interface OrbitWork {
  /** How far the zone stands from the play area's eye, in the play area's sky, AU. */
  readonly offset: Float64Array;
  /** The way straight up over the zone's place, in the play area's sky; then the world's radius and the zone's distance from its middle, AU. */
  readonly up: Float64Array;
  // each row's own numbers: NaN where it is tied
  readonly across: Float64Array;
  readonly rise: Float64Array;
  readonly held: Uint8Array;
  readonly times: Float64Array;
  readonly wide: Float64Array;
  readonly tilt: Float64Array;
  readonly face: Float64Array;
  readonly spin: Float64Array;
  /** Lit by its own star (0), by a light held against it (1), by the zone's sun (2); the held light's angles as sines and cosines. */
  readonly lamp: Uint8Array;
  readonly lampAt: Float64Array;
  /** 1 for a row that is not where the system has it, or not as large: one added, held, moved or sized by hand (`strayHides`). */
  readonly stray: Uint8Array;
  /** How large each sun is from here, its disc's radius, radians. */
  readonly sunRad: Float64Array;
  readonly beltModel: PoseModel | null;
  readonly belts: ZoneBelts | null;
}

export interface OrbitAsk {
  system: string;
  motion: SkyMotion;
  record?: ZoneWay | null;
  /** What the zone hangs in its other ways: SWG's own places, or those of a zone of the owner's own, which carry a name. */
  places?: readonly ZonePlace[];
  /** The owner's own bodies as the zone hangs them (`zoneWays.js`' `addedRow`), in order. */
  added?: readonly ZoneRow[];
  /** The look an item of the system wears on the ground, and the one a place wears in the zone. */
  lookOf?: (item: { place: string | null; look: string | null }) => string | null | undefined;
  lookAt?: (place: string) => string | null | undefined;
  lookById?: (id: string) => LookLike;
}

/** What `makeOrbit` answers: the record, its rows, the zone's belts, and every body of the system for the page's list. */
export interface OrbitMade {
  orbit: ZoneOrbit;
  rows: ZoneRow[];
  belts: ZoneBelts | null;
  bodies: ZoneBody[];
  /** Each of `places` and of `added` to the body of the system it stands for, or null. Of the two only one of his own hangs for it. */
  pairs: Map<string, string | null>;
  /** Which of `places` do not hang here: SWG's but for those brought back; of a zone of the owner's own, those the system has itself. */
  gone: Set<string>;
}

/**
 * A zone in true orbit, made once when it is hung (and by the page again at each of its numbers). The world first, then every
 * body of the system that is shown, then the owner's own. A body of his that is one of the system's by its name is that body and
 * hangs once, as he has it; the world itself always hangs.
 */
export function makeOrbit(o: OrbitAsk): OrbitMade {
  const { system, motion } = o;
  const M = motion.model;
  const record = o.record ?? null;
  const say = record?.orbit ?? {};
  const owns = say.bodies ?? {};
  const added = o.added ?? [];
  const worldBody = M.sys.bodies[M.worldI] as { id: string; kind: string; name?: string; look?: string | null };
  const pairs = pairsOf(system, M.sys as unknown as Record<string, unknown>, o.places ?? [], record?.pairs ?? null);
  const placeOf = new Map<string, string>();
  for (const [place, body] of pairs) if (body && !placeOf.has(body)) placeOf.set(body, place);
  // his own bodies asked apart from SWG's, which do not hang here: one he added takes its body from the system, never from SWG
  const his = new Map<string, string>();
  for (const [place, body] of pairsOf(system, M.sys as unknown as Record<string, unknown>, added.map((r) => ({ id: r.id, own: true, name: r.name })), record?.pairs ?? null)) {
    const stands = body && body !== worldBody.id ? body : null;
    if (stands) his.set(stands, place);
    pairs.set(place, stands);
  }
  const back = new Set(say.bring ?? []);
  const gone = new Set<string>();
  for (const p of o.places ?? []) if (!back.has(p.id) && (!p.own || pairs.get(p.id))) gone.add(p.id);
  const worldAt = new Map<string, string>();
  for (const g of (M.sys as unknown as { grounds?: { copy?: string | null; body?: string | null; world: string }[] }).grounds ?? []) if (!g.copy && g.body && !worldAt.has(g.body)) worldAt.set(g.body, planetOfWorld(g.world));
  // a look: the system's, else what the place of SWG's that stands for the body wears in this zone
  const lookOf = (it: { place: string | null; look: string | null }, body: string): { look: string; place: string } => {
    const ground = o.lookOf ? o.lookOf(it) || '' : it.look || '';
    if (ground) return { look: ground, place: it.place || '' };
    const pair = placeOf.get(body) ?? '';
    return { look: (pair && o.lookAt?.(pair)) || '', place: it.place || pair };
  };

  const rad = motion.shade ? motion.shade.worldRadius : 6360 / AU_KM;
  const wOwn: OwnNumbers = owns[worldBody.id] ?? {};
  // (the world wears what it wears in the zone's other ways: the look of the place it stands in there, before the system's)
  const wPair = placeOf.get(worldBody.id) ?? '';
  const wLook = { look: (wPair && o.lookAt?.(wPair)) || lookOf({ place: null, look: worldBody.look ?? null }, worldBody.id).look, place: wPair };
  const lowest = lowestHeight(reachOf(o.lookById?.(wOwn.look || wLook.look)));
  const height = heightOf(say, motion.dayDays * 24, lowest);
  const latDeg = (M.lat ?? 0) / DEG;
  const { up, turn } = placeTurn(latDeg, say);
  const far = (1 + height) * rad;
  const offset = Float64Array.of(far * up.x, far * up.y - rad, far * up.z);
  const away = Math.sqrt(offset[0] * offset[0] + offset[1] * offset[1] + offset[2] * offset[2]);

  const rows: ZoneRow[] = [];
  const bodies: ZoneBody[] = [];
  const item: number[] = [];
  const own: OwnNumbers[] = [];
  const hang = (row: ZoneRow, j: number, n: OwnNumbers): void => {
    rows.push(row);
    item.push(j);
    own.push(n);
  };
  const rowOf = (id: string, name: string, world: string, kind: string, n: OwnNumbers, tied: { look: string; place: string }): ZoneRow => ({
    id, name, world, kind, dir: { x: 0.5, y: 0.5, z: 0.5 }, size: 0.5, distance: 0.5,
    look: n.look || tied.look, place: n.look ? '' : tied.place, colour: '#8f8a84',
    tilt: 0, turn: 0, spin: 0, pose: null, brightness: Math.min(n.brightness ?? 1, OWN_RANGE.brightness[1]), light: { x: 0.5, y: 0.5, z: 0.5 },
  });

  const worldRow = rowOf(`system:${system}:${worldBody.id}`, worldBody.name || worldBody.id, planetOfWorld(motion.world), worldBody.kind, wOwn, wLook);
  hang(worldRow, -1, wOwn);
  bodies.push({
    id: worldRow.id, key: worldBody.id, i: M.worldI, j: -1, name: worldRow.name, kind: worldBody.kind, belt: false, world: worldRow.world, pair: '',
    ground: true, shown: true, own: wOwn, tied: { yaw: 0, pitch: 0, size: widthAt(height), look: wLook.look, spin: 0 }, row: worldRow,
  });
  const nth = new Map<string, number>();
  for (let j = 0; j < motion.m; j++) {
    const it = motion.items[j];
    const b = M.sys.bodies[M.items[j].body];
    if (it.star || it.sheet) continue;
    let k = 0;
    if (b.kind === 'group') {
      k = (nth.get(b.id) ?? 0) + 1;
      nth.set(b.id, k);
    }
    const key = ownKeyOf(b.id, k);
    const n: OwnNumbers = owns[key] ?? {};
    // (the place that hangs here for it: one of his own alone)
    const mine = k ? '' : his.get(b.id) ?? '';
    const belt = b.kind === 'belt';
    const ground = belt ? (b as { drawn?: boolean }).drawn !== false : it.drawn;
    const shown = !mine && (n.shown ?? ground);
    if (mine && worldAt.has(b.id)) for (const r of added) if (r.id === mine) r.world = worldAt.get(b.id)!;
    const kind = b.kind === 'group' ? 'moon' : b.kind;
    const tied = lookOf(it, b.id);
    const row = belt ? null : rowOf(`system:${system}:${key}`, it.name || b.id, k ? '' : worldAt.get(b.id) ?? '', kind, n, tied);
    bodies.push({
      id: `system:${system}:${key}`, key, i: M.items[j].body, j, name: it.name || b.id, kind, belt, world: row?.world ?? '', pair: mine, ground, shown, own: n,
      tied: belt ? null : { yaw: 0, pitch: 0, size: 0, look: tied.look, spin: motion.ownSpinDeg[j] / 86400 }, row,
    });
    if (row && shown) hang(row, j, n);
    motion.shade?.setCasts(j, shown);
  }
  for (const r of added) hang(r, -2, {});
  // from up here the world is a body of the sky as well, and its moons' shadows lie on it
  motion.shade?.seeWorld();
  motion.shade?.moved.fill(0);

  const n = rows.length;
  const f = (k: number): Float64Array => new Float64Array(k * n).fill(0.5);
  const kit = zoneBeltKit(M as unknown as PoseModel, bodies);
  const work: OrbitWork = {
    offset, up: Float64Array.of(up.x, up.y, up.z, rad, far),
    across: new Float64Array(n), rise: new Float64Array(n), held: new Uint8Array(n), times: new Float64Array(n).fill(1), wide: new Float64Array(n).fill(Number.NaN),
    tilt: new Float64Array(n), face: new Float64Array(n), spin: new Float64Array(n).fill(Number.NaN), lamp: new Uint8Array(n), lampAt: new Float64Array(3 * n),
    stray: new Uint8Array(n), sunRad: new Float64Array(2).fill(0.5),
    beltModel: kit?.model ?? null,
    belts: kit && { beltKit: kit.beltKit, belts: new Float64Array(BELT_STRIDE * kit.beltKit.count).fill(0.5), beltCount: kit.beltKit.count },
  };
  const orbit: ZoneOrbit = {
    motion, n, rows, item: Int16Array.from(item),
    dir: f(3), size: f(1), dist: f(1), light: f(3), pose: f(9), spinTurn: new Float64Array(n),
    suns: motion.secondJ >= 0 ? 2 : 1, sun: new Float64Array(6).fill(0.5), celestial: new Float64Array(9).fill(0.5), share: new Float64Array(motion.secondJ >= 0 ? 6 : 3).fill(1), worldLit: new Float64Array(1).fill(0.5),
    largest: new Float64Array(n), turn, height, lowest,
    bright: say.bright ?? brightStart(worldBody.id), dark: say.dark ?? ORBIT_START.dark, moons: say.moons !== false, work,
  };
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    const j = item[i];
    const z = own[i];
    if (j === -2) {
      // one of his own: where he put it, still
      orbit.dir.set([r.dir.x, r.dir.y, r.dir.z], 3 * i);
      orbit.size[i] = orbit.largest[i] = r.size;
      orbit.dist[i] = r.distance;
      work.stray[i] = 1;
      work.lamp[i] = 2;
      if (r.light) {
        work.lamp[i] = 3;
        orbit.light.set([r.light.x, r.light.y, r.light.z], 3 * i);
      }
      continue;
    }
    r.pose =orbit.pose.subarray(9 * i, 9 * i + 9);
    work.tilt[i] = (z.tilt ?? 0) * DEG;
    work.face[i] = (z.turn ?? 0) * DEG;
    if (j >= 0) {
      if (z.hold) {
        const d = skyDirection(z.hold.yaw, z.hold.pitch);
        work.held[i] = 1;
        orbit.dir.set([d.x, d.y, d.z], 3 * i);
      } else {
        work.across[i] = (z.across ?? 0) * DEG;
        work.rise[i] = (z.up ?? 0) * DEG;
      }
      if (z.size !== undefined) work.wide[i] = z.size;
      if (z.distance !== undefined) work.times[i] = z.distance;
      if (z.spin !== undefined) work.spin[i] = z.spin;
      if (work.held[i] || work.across[i] !== 0 || work.rise[i] !== 0 || z.size !== undefined || work.times[i] !== 1) {
        work.stray[i] = 1;
        if (motion.shade) motion.shade.moved[j] = 1;
      }
    }
    const src = z.light?.source;
    if (src === 'zone-sun') work.lamp[i] = 2;
    else if (src === 'fixed' || src === 'painted') {
      // a light held against it (`places.js`' `heldLight` works from two angles) as right, up and toward the eye: the very sum the
      // page and the other ways use, read back on a body straight ahead, whose right is +X and whose up is +Y; none where the look paints its own
      const l = lightWay(z.light!, { x: 0, y: 0, z: -1 }, (o.lookById?.(r.look) ?? null) as Parameters<typeof lightWay>[2]);
      work.lamp[i] = l ? 1 : 2;
      if (l) work.lampAt.set([l.x, l.y, l.z], 3 * i);
    }
    // the widest it is ever drawn: its own size, or its body at its nearest to the zone
    if (j < 0) orbit.largest[i] = widthAt(height);
    else if (z.size !== undefined) orbit.largest[i] = z.size;
    else {
      const near = Math.max(motion.nearDist[j] - away, motion.nearDist[j] * 0.02);
      const s = Math.min(motion.largestDeg[j], 170) * DEG;
      orbit.largest[i] = Math.min(170, (2 * Math.atan((Math.tan(s / 2) * motion.nearDist[j]) / (near * work.times[i]))) / DEG);
    }
    if (work.lamp[i] === 2) r.light = null;
  }
  // the world's face: its axis, and its longitude nought where the play area's own longitude puts it
  const lon = (M.lonDeg ?? 0) * DEG;
  const la = M.lat ?? 0;
  const face = { x: Math.sin(lon), y: Math.cos(lon) * Math.cos(la), z: -Math.cos(lon) * Math.sin(la) };
  const axis = { x: 0, y: Math.sin(la), z: Math.cos(la) };
  const A = turnWay(turn, axis);
  const Z = turnWay(turn, face);
  orbit.pose.set([A.y * Z.z - A.z * Z.y, A.z * Z.x - A.x * Z.z, A.x * Z.y - A.y * Z.x, A.x, A.y, A.z, Z.x, Z.y, Z.z], 0);
  const down = turnWay(turn, { x: -up.x, y: -up.y, z: -up.z });
  orbit.dir.set([down.x, down.y, down.z], 0);
  orbit.size[0] = widthAt(height);
  orbit.dist[0] = SYSTEM_FROM + PER_AU * far;
  worldRow.dir = { ...down };
  worldRow.size = orbit.size[0];
  worldRow.distance = orbit.dist[0];
  ownTurns(orbit, 0);
  const at = yawPitchOf(down);
  bodies[0].tied!.yaw = at.yaw;
  bodies[0].tied!.pitch = at.pitch;
  return { orbit, rows, belts: work.belts, bodies, pairs, gone };
}

// ---------------------------------------------------------------- a step

/** Row `i`'s own turn about its axis and its lean about the line to the eye, into its pose (`zoneWays.js`' `turnPose`, twice, in place). */
function ownTurns(orbit: ZoneOrbit, i: number): void {
  const w = orbit.work;
  const p = orbit.pose;
  const o = 9 * i;
  const o3 = 3 * i;
  for (let pass = 0; pass < 2; pass++) {
    const a = pass === 0 ? w.face[i] : w.tilt[i];
    if (a === 0) continue;
    const ax = pass === 0 ? p[o + 3] : -orbit.dir[o3];
    const ay = pass === 0 ? p[o + 4] : -orbit.dir[o3 + 1];
    const az = pass === 0 ? p[o + 5] : -orbit.dir[o3 + 2];
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (let k = o; k < o + 9; k += 3) {
      const x = p[k];
      const y = p[k + 1];
      const z = p[k + 2];
      const d = (ax * x + ay * y + az * z) * (1 - c);
      p[k] = x * c + (ay * z - az * y) * s + ax * d;
      p[k + 1] = y * c + (az * x - ax * z) * s + ay * d;
      p[k + 2] = z * c + (ax * y - ay * x) * s + az * d;
    }
  }
}

/** The whole of the eclipse: how much of it is drawn is the record's own `dark`. */
const WHOLE = { eclipse: 1 };

/**
 * The zone's sky at the day's unbroken count (`DayCycle.count`): once a frame, before the day is stepped. The play area's sky is
 * moved to that moment, and every number of `orbit` that is not fixed is written from it, in the arrays and in the rows. Makes nothing.
 */
export function orbitStep(orbit: ZoneOrbit, day: { readonly count: number }): void {
  const mo = orbit.motion;
  mo.at(day);
  const w = orbit.work;
  const Q = orbit.turn;
  const off = w.offset;
  const dir = orbit.dir;
  const light = orbit.light;
  const pose = orbit.pose;
  const src = mo.dir;
  const rows = orbit.rows;
  const T = mo.T;
  const n = orbit.n;

  // the suns, seen from the zone
  for (let k = 0; k < orbit.suns; k++) {
    const j = k === 0 ? mo.casterJ : mo.secondJ;
    const j3 = 3 * (j >= 0 ? j : 0);
    const d = mo.dist[j >= 0 ? j : 0];
    const x = d * src[j3] - off[0];
    const y = d * src[j3 + 1] - off[1];
    const z = d * src[j3 + 2] - off[2];
    const l = Math.sqrt(x * x + y * y + z * z);
    orbit.sun[3 * k] = (Q[0] * x + Q[1] * y + Q[2] * z) / l;
    orbit.sun[3 * k + 1] = (Q[3] * x + Q[4] * y + Q[5] * z) / l;
    orbit.sun[3 * k + 2] = (Q[6] * x + Q[7] * y + Q[8] * z) / l;
  }
  // the stars turn with everything else
  const C = mo.celestial;
  for (let k = 0; k < 9; k += 3) {
    orbit.celestial[k] = Q[0] * C[k] + Q[1] * C[k + 1] + Q[2] * C[k + 2];
    orbit.celestial[k + 1] = Q[3] * C[k] + Q[4] * C[k + 1] + Q[5] * C[k + 2];
    orbit.celestial[k + 2] = Q[6] * C[k] + Q[7] * C[k + 1] + Q[8] * C[k + 2];
  }

  for (let i = 0; i < n; i++) {
    const j = orbit.item[i];
    const i3 = 3 * i;
    if (j >= 0) {
      const j3 = 3 * j;
      const d = mo.dist[j];
      const vx = d * src[j3] - off[0];
      const vy = d * src[j3 + 1] - off[1];
      const vz = d * src[j3 + 2] - off[2];
      let l = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (l < 1e-12) l = 1e-12;
      if (w.held[i] === 0) {
        let x = (Q[0] * vx + Q[1] * vy + Q[2] * vz) / l;
        let y = (Q[3] * vx + Q[4] * vy + Q[5] * vz) / l;
        let z = (Q[6] * vx + Q[7] * vy + Q[8] * vz) / l;
        const across = w.across[i];
        const rise = w.rise[i];
        if (across !== 0 || rise !== 0) {
          // `places.js`' `offsetDir`, in place
          const az = Math.atan2(x, -z) + across;
          let el = Math.asin(y < -1 ? -1 : y > 1 ? 1 : y) + rise;
          el = el < -Math.PI / 2 ? -Math.PI / 2 : el > Math.PI / 2 ? Math.PI / 2 : el;
          const ce = Math.cos(el);
          x = Math.sin(az) * ce;
          y = Math.sin(el);
          z = -Math.cos(az) * ce;
        }
        dir[i3] = x;
        dir[i3 + 1] = y;
        dir[i3 + 2] = z;
      }
      const times = w.times[i];
      const wide = w.wide[i];
      if (wide === wide) orbit.size[i] = wide;
      else {
        const s = (2 * Math.atan((Math.tan((mo.sizeNow[j] * DEG) / 2) * d) / (l * times))) / DEG;
        orbit.size[i] = s > 170 ? 170 : s;
      }
      orbit.dist[i] = SYSTEM_FROM + PER_AU * l * times;
      const o = 9 * i;
      const q = 9 * j;
      for (let k = 0; k < 9; k += 3) {
        const x = mo.pose[q + k];
        const y = mo.pose[q + k + 1];
        const z = mo.pose[q + k + 2];
        pose[o + k] = Q[0] * x + Q[1] * y + Q[2] * z;
        pose[o + k + 1] = Q[3] * x + Q[4] * y + Q[5] * z;
        pose[o + k + 2] = Q[6] * x + Q[7] * y + Q[8] * z;
      }
      if (w.face[i] !== 0 || w.tilt[i] !== 0) ownTurns(orbit, i);
      const spin = w.spin[i];
      if (spin === spin) {
        const turns = (T * 86400 * spin) / 360;
        orbit.spinTurn[i] = turns - Math.floor(turns);
      } else if (mo.locked[j]) orbit.spinTurn[i] = 0;
      else orbit.spinTurn[i] = mo.spinTurn[j];
    }
    const lamp = w.lamp[i];
    if (lamp === 0) {
      // its own star: the world's as the sky has it, a body's its own
      let x = mo.sun.x;
      let y = mo.sun.y;
      let z = mo.sun.z;
      if (j >= 0) {
        x = mo.light[3 * j];
        y = mo.light[3 * j + 1];
        z = mo.light[3 * j + 2];
      }
      light[i3] = Q[0] * x + Q[1] * y + Q[2] * z;
      light[i3 + 1] = Q[3] * x + Q[4] * y + Q[5] * z;
      light[i3 + 2] = Q[6] * x + Q[7] * y + Q[8] * z;
    } else if (lamp === 1) {
      // held against it: `places.js`' `heldLight`, in place (right, up along the sky, back toward the eye)
      const x = dir[i3];
      const y = dir[i3 + 1];
      const z = dir[i3 + 2];
      const h = Math.sqrt(x * x + z * z);
      const rx = h > 1e-6 ? -z / h : 1;
      const rz = h > 1e-6 ? x / h : 0;
      const a = w.lampAt[i3];
      const b = w.lampAt[i3 + 1];
      const c = w.lampAt[i3 + 2];
      light[i3] = a * rx - b * y * rz - c * x;
      light[i3 + 1] = b * (x * rz - z * rx) - c * y;
      light[i3 + 2] = a * rz + b * y * rx - c * z;
    } else if (lamp === 2) {
      light[i3] = orbit.sun[0];
      light[i3 + 1] = orbit.sun[1];
      light[i3 + 2] = orbit.sun[2];
    }
    // the same in the row, for what holds a row (an added one stands still)
    if (j === -2) continue;
    const r = rows[i];
    r.dir.x = dir[i3];
    r.dir.y = dir[i3 + 1];
    r.dir.z = dir[i3 + 2];
    r.size = orbit.size[i];
    r.distance = orbit.dist[i];
    const rl = r.light;
    if (rl !== null) {
      rl.x = light[i3];
      rl.y = light[i3 + 1];
      rl.z = light[i3 + 2];
    }
  }
  orbit.worldLit[0] = 0.5 + 0.5 * (w.up[0] * mo.sun.x + w.up[1] * mo.sun.y + w.up[2] * mo.sun.z);

  const belts = w.belts;
  if (belts !== null && w.beltModel !== null) {
    const B = belts.belts;
    beltsInto(w.beltModel, mo.state as unknown as PoseState, belts.beltKit, B);
    for (let k = 0; k < belts.beltCount; k++) {
      for (let v = 0; v < 3; v++) {
        // a belt's pole, the way to its middle and the way to the sun
        const o = k * BELT_STRIDE + (v === 0 ? 0 : v === 1 ? 3 : 8);
        const x = B[o];
        const y = B[o + 1];
        const z = B[o + 2];
        B[o] = Q[0] * x + Q[1] * y + Q[2] * z;
        B[o + 1] = Q[3] * x + Q[4] * y + Q[5] * z;
        B[o + 2] = Q[6] * x + Q[7] * y + Q[8] * z;
      }
    }
  }

  if (mo.shade !== null) {
    const h = mo.shade.held;
    // the second sun first, so that the registers are left at the star's
    if (orbit.suns === 2) {
      holdZone(orbit);
      const j = mo.secondJ;
      const d = mo.dist[j];
      for (let k = 0; k < 3; k++) h[HELD_AT.second + k] = d * src[3 * j + k];
      mo.shade.heldLight(WHOLE);
      for (let k = 0; k < 3; k++) orbit.share[3 + k] = h[HELD_AT.share + k];
      w.sunRad[1] = h[HELD_AT.sunRad];
    }
    holdZone(orbit);
    mo.shade.heldLight(WHOLE);
    orbit.share[0] = h[HELD_AT.share];
    orbit.share[1] = h[HELD_AT.share + 1];
    orbit.share[2] = h[HELD_AT.share + 2];
    w.sunRad[0] = h[HELD_AT.sunRad];
    if (orbit.moons) strayHides(orbit);
  }
}

/**
 * What the bodies the shade does not know of hide (`OrbitWork.stray`: it works from the system's places and sizes): each takes the
 * light by the share of the sun's disc its own disc covers, where the zone draws the two, by the shade's own smooth rule.
 */
function strayHides(orbit: ZoneOrbit): void {
  const w = orbit.work;
  const dir = orbit.dir;
  const sun = orbit.sun;
  for (let i = 1; i < orbit.n; i++) {
    if (w.stray[i] === 0) continue;
    const R = (orbit.size[i] * DEG) / 2;
    for (let k = 0; k < orbit.suns; k++) {
      const c = dir[3 * i] * sun[3 * k] + dir[3 * i + 1] * sun[3 * k + 1] + dir[3 * i + 2] * sun[3 * k + 2];
      const apart = Math.acos(c < -1 ? -1 : c > 1 ? 1 : c);
      const r = w.sunRad[k];
      const hi = R + r;
      if (apart >= hi) continue;
      const lo = R > r ? R - r : r - R;
      const t = apart > lo ? (apart - lo) / (hi - lo) : 0;
      const most = R < r ? (R * R) / (r * r) : 1;
      const left = 1 - most * (1 - t * t * (3 - 2 * t));
      orbit.share[3 * k] *= left;
      orbit.share[3 * k + 1] *= left;
      orbit.share[3 * k + 2] *= left;
    }
  }
}

/** The zone laid into the shade's registers as a held body (`skyShade.ts`' `heldLight`): the way to it from the play area's eye, its distance from the world's middle, and what it sees. */
function holdZone(orbit: ZoneOrbit): void {
  const w = orbit.work;
  const h = orbit.motion.shade!.held;
  const x = w.offset[0];
  const y = w.offset[1];
  const z = w.offset[2];
  const l = Math.sqrt(x * x + y * y + z * z);
  if (l > 1e-15) {
    h[HELD_AT.dir] = x / l;
    h[HELD_AT.dir + 1] = y / l;
    h[HELD_AT.dir + 2] = z / l;
  } else {
    h[HELD_AT.dir] = 0;
    h[HELD_AT.dir + 1] = 1;
    h[HELD_AT.dir + 2] = 0;
  }
  h[HELD_AT.km] = w.up[4] * AU_KM;
  h[HELD_AT.sees] = orbit.moons ? 1 : 2;
  h[HELD_AT.second] = h[HELD_AT.second + 1] = h[HELD_AT.second + 2] = 0;
}

// ---------------------------------------------------------------- how much of the day is dark

/**
 * How the dark is asked. The world's shadow comes by once a day and misses the zone in some seasons of its year, so it is asked over
 * whole days (`days` of them, spread over `years`, each at `moments`); the moons' come by seldom, and stay for a day and more where a
 * moon goes round at about the zone's own pace, so they are asked the whole of the year ahead through, about every so many `minutes`:
 * never a whole number of times a day (`apart` on top of it), for a giant comes by at the same hour each day, and asked at the same
 * hours each day the year's dark came out a fifth too much or too little by the minute the page was opened.
 */
const DARK_ASK = { days: 60, years: 5, moments: 96, yearDays: 365.25, minutes: 12, apart: 0.618 } as const;

/**
 * How much of a zone's time is dark, with less than half the sun's light, by the game's own shade for its height and place
 * (`SkyShade.heldLight`): the world's own shadow by itself, which is the zone's night, then what its moons add to it. Worked a few
 * moments at a time (`step`), on a state of its own, so a page that asks it never waits for it.
 */
export class DarkShare {
  /** The share of the zone's day behind its world, 0 to 1, once `nightDone`. */
  night = 0;
  nightDone = false;
  /** Once `done`, where the moons can hide the sun: the share of the year ahead that only they make dark; the longest such darkness, hours, with the world's own night where it runs into one; and the bodies that make it, the one that does most first. */
  moons = 0;
  longest = 0;
  who: string[] = [];
  done = false;
  private readonly orbit: ZoneOrbit;
  private readonly state: Record<string, unknown>;
  private at = 0;
  private dark = 0;
  /** The darkness gone through now, moments, and whether a moon has had a part in it. */
  private run = 0;
  private theirs = false;
  private readonly times = new Map<number, number>();
  private readonly from: number;
  /** The days from one moment the moons are asked at to the next. */
  private readonly every: number;
  constructor(orbit: ZoneOrbit, nowMs = Date.now()) {
    this.orbit = orbit;
    this.state = makeSkyState(orbit.motion.model as unknown as Record<string, unknown>);
    this.from = realDays(nowMs);
    const { dayDays } = orbit.motion;
    this.every = dayDays / (Math.max(1, Math.round((dayDays * 1440) / DARK_ASK.minutes)) + DARK_ASK.apart);
    if (!orbit.motion.shade || !(orbit.motion.dayDays > 0)) this.nightDone = this.done = true;
  }
  /** Goes on for about `ms`; answers whether it is done. The orbit's own next step is as it would have been. */
  step(ms = 4): boolean {
    if (this.done) return true;
    const mo = this.orbit.motion;
    const shade = mo.shade!;
    const until = performance.now() + ms;
    const keep = Float64Array.from(shade.held);
    // a body moved by hand is counted where the system has it: it passes before the sun about as often there
    const moved = Uint8Array.from(shade.moved);
    shade.moved.fill(0);
    holdZone(this.orbit);
    shade.workFrom(this.state as unknown as Parameters<typeof shade.workFrom>[0]);
    do {
      if (this.nightDone) this.moonMoment();
      else this.nightMoment();
    } while (!this.done && ((this.at & 15) !== 0 || performance.now() < until));
    shade.held.set(keep);
    shade.moved.set(moved);
    shade.workFrom(mo.state as unknown as Parameters<typeof shade.workFrom>[0]);
    return this.done;
  }
  /** The sky moved to a real day of the shared clock. */
  private go(days: number): void {
    this.state.next = days;
    skyAtNext(this.orbit.motion.model as unknown as Record<string, unknown>, this.state);
  }
  /** Whether the zone is dark there, by all that hides the sun (`sees` 1) or by its world alone (2). */
  private isDark(sees: 1 | 2): boolean {
    const shade = this.orbit.motion.shade!;
    const h = shade.held;
    h[HELD_AT.sees] = sees;
    shade.heldLight(WHOLE);
    return 0.2126 * h[HELD_AT.share] + 0.7152 * h[HELD_AT.share + 1] + 0.0722 * h[HELD_AT.share + 2] < 0.5;
  }
  private nightMoment(): void {
    const { dayDays } = this.orbit.motion;
    const day = Math.floor(this.at / DARK_ASK.moments);
    const part = (this.at % DARK_ASK.moments) / DARK_ASK.moments;
    // whole days of the world's own, so that every one of them is seen through
    const whole = Math.floor((this.from + (day * DARK_ASK.years * DARK_ASK.yearDays) / DARK_ASK.days) / dayDays);
    this.go((whole + part) * dayDays);
    if (this.isDark(2)) this.dark++;
    if (++this.at < DARK_ASK.days * DARK_ASK.moments) return;
    this.night = this.dark / this.at;
    this.nightDone = true;
    this.done = !this.orbit.moons;
    this.at = this.dark = 0;
  }
  private moonMoment(): void {
    const { shade, items } = this.orbit.motion;
    const all = Math.round(DARK_ASK.yearDays / this.every);
    this.go(this.from + this.at * this.every);
    if (this.isDark(1)) {
      this.run++;
      const who = Array.from(shade!.heldWho.subarray(0, shade!.held[HELD_AT.n])).filter((k) => k >= 0);
      if (who.length && !this.isDark(2)) {
        this.dark++;
        this.theirs = true;
        for (const k of who) this.times.set(k, (this.times.get(k) ?? 0) + 1);
      }
    } else this.lit();
    if (++this.at < all) return;
    this.lit();
    this.moons = this.dark / all;
    this.who = [...this.times].sort((a, b) => b[1] - a[1]).map(([k]) => items[k].name);
    this.done = true;
  }
  /** The end of a darkness: the longest a moon had a part in is kept. */
  private lit(): void {
    if (this.theirs) this.longest = Math.max(this.longest, this.run * this.every * 24);
    this.run = 0;
    this.theirs = false;
  }
}

/** Where a body stands and how it is tied now, for the page's sliders: what `orbitStep` last wrote, read into `bodies`. */
export function readTied(made: OrbitMade): void {
  const { orbit, bodies } = made;
  const mo = orbit.motion;
  const off = orbit.work.offset;
  for (const b of bodies) {
    if (!b.tied || b.j < 0) continue;
    const d = mo.dist[b.j];
    const v = { x: d * mo.dir[3 * b.j] - off[0], y: d * mo.dir[3 * b.j + 1] - off[1], z: d * mo.dir[3 * b.j + 2] - off[2] };
    const l = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1e-12;
    const at = yawPitchOf(turnWay(orbit.turn, v));
    b.tied.yaw = at.yaw;
    b.tied.pitch = at.pitch;
    b.tied.size = Math.min(170, (2 * Math.atan((Math.tan((mo.sizeNow[b.j] * DEG) / 2) * d) / (l * (b.own.distance ?? 1)))) / DEG);
  }
}
