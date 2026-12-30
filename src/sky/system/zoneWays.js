// How a space zone is filled besides SWG's own bodies: what the owner chose for it, which of SWG's bodies stands for which body
// of the zone's star system, and where the rest of that system stands in the zone's sky. The space body viewer and the game call
// the same functions here, so a body hangs in one where it hangs in the other. Plain JavaScript, like `system.js`: no page, no
// three.js, nothing asked of the disk.
//
// **What is kept** (`zoneWays` in the owner's file of choices, and in the game's file): one record a zone, and none for a zone
// nobody touched, which then hangs exactly as SWG has it. A record:
//   way     'system' where the zone's star system is hung round SWG's bodies, 'orbit' where the zone is in true orbit
//           (`zoneOrbit.ts`); left out, as SWG has it (and the owner's own added bodies in every one)
//   world   the ground world the zone hangs over, where the zone serves several (Corellia's serves Talus too); left out, its own
//   pairs   SWG's place to the system's body it stands for, only where it differs from the table below; '' for none
//   system  { bodies: { <body>: its own numbers } }, only what was moved away from the system's: a number that is not there is
//           TIED, and follows the system. Nothing here is ever written back to a system or a ground
//   orbit   the same for a zone in true orbit, with numbers of its own, so that going from one way to another and back loses
//           nothing: { height, east, north, lean, facing, bright, dark } (`ORBIT_RANGE`), each only where he moved it; `moons`
//           false where only the world hides the sun; `bring`, SWG's bodies that hang there after all; `bodies`, as `system`'s
//   hide    bodies of the owner's own put out of this zone's sky for now
//   sunInGame  the zone's sun as the page has it goes to the game
// The game's file has besides: `added` (each body the owner added to one of SWG's zones, its numbers whole) and `sun` (what he
// moved of the zone's sun, where he sends it).
//
// **Where the system stands.** SWG's bodies and the zone's sun stay where they are. The system, as its ground world sees it at
// that moment, is turned as one piece until its sun lies on the zone's sun and its orbits lie as level as that leaves them, so
// every body stands at its true angle from the sun and is lit from its own star. Its angle from SWG's moons is not true and
// cannot be: those are where SWG put them. The system's bodies are placed when the zone is made and stand still.

import { lightSourcesFor, offsetDir, placeLight, skyDirection, yawPitchOf } from './places.js';
import { BELT_STRIDE, beltKitOf, beltsInto } from './beltSky.ts';
import { DIALS } from './system.js';
import { planetOfWorld, worldOver, worldsUnder } from './worldDays.ts';

const DEG = Math.PI / 180;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------------------------------------
// which of SWG's bodies is which of the system's

/**
 * SWG's zone bodies that stand for a body of a star system, as '<system>/<body>'. The planets are the lore's; most moons are our
 * guesses, and the page lets the owner change each. One of SWG's bodies stands for one of the system's and no two for the same:
 * over Endor three of SWG's small moons are of the nine, and the one that wears that moon's look is it.
 */
export const SPACE_PAIRS = {
  'space_tatooine:planet_tatooine': 'tatoo/tatooine', 'space_tatooine:planet_tatooine_moon': 'tatoo/ghomrassen',
  'space_tatooine:planet_tatooine_moon_02#1': 'tatoo/guermessa', 'space_tatooine:planet_tatooine_moon_02#2': 'tatoo/chenini',
  'space_naboo:planet_naboo': 'naboo/naboo', 'space_naboo:planet_naboo_moon#1': 'naboo/ohma', 'space_naboo:planet_naboo_moon#2': 'naboo/rori', 'space_naboo:planet_naboo_moon#3': 'naboo/third',
  'space_corellia:planet_corellia': 'corell/corellia', 'space_corellia:planet_corl_moon_01#1': 'corell/talon', 'space_corellia:planet_corl_moon_01#2': 'corell/treta',
  'space_corellia:planet_corl_moon_01#3': 'corell/gus',
  'space_dantooine:planet_dantooine': 'dina/dantooine', 'space_dantooine:planet_naboo_moon#2': 'dina/m1', 'space_dantooine:planet_naboo_moon#1': 'dina/m2',
  'space_dathomir:planet_dathomir': 'domir/dathomir', 'space_dathomir:planet_tatooine_moon_02#1': 'domir/m1', 'space_dathomir:planet_tatooine_moon_02#2': 'domir/m2',
  'space_dathomir:planet_tatooine_moon_02#3': 'domir/m3',
  'space_endor:planet_gas_endor': 'endor/giant', 'space_endor:planet_endor': 'endor/forest', 'space_endor:planet_naboo_moon#2': 'endor/kefbir',
  'space_endor:planet_tatooine_moon': 'endor/m2',
  'space_yavin4:planet_yavin': 'yavin/prime', 'space_yavin4:planet_yavin4': 'yavin/yavin4', 'space_yavin4:planet_naboo_moon#1': 'yavin/y8',
  'space_yavin4:planet_tatooine_moon_03': 'yavin/y13', 'space_yavin4:planet_naboo_moon#2': 'yavin/lesser',
  'space_lok:planet_lok': 'karthakk/lok', 'space_lok:planet_tatooine_moon': 'karthakk/khons', 'space_lok:planet_tatooine_moon_02#1': 'karthakk/m2',
  'space_lok:planet_tatooine_moon_02#2': 'karthakk/m3',
  'space_kashyyyk:planet_kashyyyk': 'kashyyyk/kashyyyk', 'space_kashyyyk:planet_tatooine_moon_02': 'kashyyyk/m3',
  'space_ord_mantell:planet_ord_mantell': 'brightjewel/ordmantell', 'space_ord_mantell:planet_ord_mantell_moon#1': 'brightjewel/quantxi',
  'space_light1:planet_kessel': 'kessel/kessel', 'space_light1:planet_tatooine_moon_03#1': 'kessel/garrison',
};

const plainName = (s) => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Each of a zone's own places to the system's body it stands for (by the body's id), or null: `places` SWG's of that zone, or a
 * zone of the owner's own, whose bodies carry a name and are paired by it. `own` is the record's `pairs`, which win. A body
 * already taken is not given twice: the first in the zone's order has it. A star is no body a zone hangs, so none is paired by
 * its name ("Utapau (the star)" beside the world Utapau).
 */
export function pairsOf(system, sys, places, own = null) {
  const out = new Map();
  const ids = new Set((sys?.bodies || []).map((b) => b.id));
  const byName = new Map();
  for (const b of sys?.bodies || []) if (b.kind !== 'star' && b.kind !== 'pair' && !byName.has(plainName(b.name))) byName.set(plainName(b.name), b.id);
  const taken = new Set();
  const give = (place, body) => {
    const free = body && ids.has(body) && !taken.has(body);
    if (free) taken.add(body);
    out.set(place, free ? body : null);
  };
  // the owner's first, so the table's guess never keeps from him the body he chose
  for (const p of places) if (own && typeof own[p.id] === 'string') give(p.id, own[p.id]);
  for (const p of places) {
    if (out.has(p.id)) continue;
    const said = SPACE_PAIRS[p.id];
    if (said !== undefined) {
      const [s, b] = said.split('/');
      give(p.id, s === system ? b : null);
    } else give(p.id, p.own ? byName.get(plainName(p.name)) || null : null);
  }
  return out;
}

// (which world a zone hangs over is the server's to know too: `worldDays.ts`)
export { planetOfWorld, worldOver, worldsUnder };

// ---------------------------------------------------------------------------------------------
// the record made safe

/**
 * What a number of a system's body in a zone may be: the page's sliders, the writer and the game's reader all hold to these. A size
 * is degrees across, as every size of the page is, so one set by hand is that size whenever the zone is made; a distance is so many
 * times the system's.
 */
export const OWN_RANGE = {
  across: [-180, 180], up: [-90, 90], size: [0.05, 170], distance: [0.05, 20],
  tilt: [-180, 180], turn: [-180, 180], spin: [-20, 20], brightness: [0, 8],
};
/**
 * A belt's own Brightness in a zone, times the system's: as far as the system's own goes, since a world that stands in the dust
 * sees its belt far too faintly at 1, and the ground's sky keeps its own. A file may hold nought. The two together stop at the top.
 */
export const BELT_OWN = [DIALS.beltBrightness.min, DIALS.beltBrightness.max];
/** What the reader lets by: a record does not say which of its bodies is a belt, so a body's is held to its own range where it is hung. */
const KEPT = { ...OWN_RANGE, brightness: [0, BELT_OWN[1]] };
/** What each is where it is tied: nothing moved, one times the system's own. A size, a spin and a look have the system's instead (`tied`). */
export const OWN_START = { across: 0, up: 0, distance: 1, tilt: 0, turn: 0, brightness: 1 };
/** Where a zone's body may be lit from: the zone's sun, a light held against it, or the one painted on its look. */
export const SPACE_LIGHTS = lightSourcesFor({ space: true });
/** Where the light on a system's body may come from: its own star, or as any body of a zone. */
export const OWN_LIGHTS = ['star', ...SPACE_LIGHTS];
/** The numbers a body of a zone may be given on its page, and their ranges: SWG's own, one of a zone of the owner's, or one he added. */
export const ADDED_RANGE = {
  yaw: [-720, 720], pitch: [-90, 90], size: [0.01, 179], distance: [0.001, 1e7], tilt: [-180, 180], turn: [-180, 180], spin: [-20, 20], brightness: [0, 8],
};
/**
 * A zone in true orbit (`zoneOrbit.ts`): how high over its world's ground, in the world's own radii; how far east and north of the
 * play area it stands, degrees; how far the world is leaned up out of the straight below, and the way the whole sky faces, degrees;
 * how brightly the sun lights the bodies of the sky, the world first, times what lights a ship; how much of the light the world's
 * shadow takes. A height left out is the true one, a zone goes no lower than the look of its world lets it, and a latitude stops at
 * the pole.
 */
export const ORBIT_RANGE = { height: [0.05, 10], east: [-180, 180], north: [-180, 180], lean: [-180, 180], facing: [-180, 180], bright: [0, 2], dark: [0, 1] };
/**
 * What each is where nobody moved it. The bodies take three tenths, the owner's number: space is seen at one steady exposure, set for
 * SWG's planets, which hang lit from the side, and from over its day side a world is seen lit full in the face, its middle some twice as
 * bright, where cloud and sand are one white (a half was still too much). The dark takes nine tenths: the light a ship is seen by in a shadow is the stars' and the planet's own dark
 * face, some millionths of the sun's, and at all of it nothing of a ship is left to fly by.
 */
export const ORBIT_START = { east: 0, north: 0, lean: 0, facing: 0, bright: 0.3, dark: 0.9 };
/** The worlds whose zone starts at another brightness than the rest: his eye, over each. */
const BRIGHT_OVER = { tatooine: 0.4 };
/** How brightly a zone's bodies are lit where nobody moved it, by the world it hangs over. */
export const brightStart = (world) => BRIGHT_OVER[world] ?? ORBIT_START.bright;
const ANGLES = { azimuth: [-360, 360], elevation: [-90, 90] };
/** The most bodies a zone's record is read with. */
const MOST = 64;

const ZONE = /^space_[a-z0-9_]{1,40}$/;
const PLACE = /^space_[a-z0-9_]{1,40}:[a-z0-9_]{1,60}(?:#\d{1,3})?$/;
const BODY = /^[A-Za-z0-9_.#-]{1,64}$/;
const LOOK = /^[A-Za-z0-9_.:#-]{1,96}$/;
const COLOUR = /^#[0-9a-f]{6}$/i;
const NAME = /^[^\u0000-\u001f\u007f<>\\/]{1,80}$/u;

function numbers(raw, ranges, count) {
  const out = {};
  for (const [k, [lo, hi]] of Object.entries(ranges)) {
    if (raw[k] === undefined || raw[k] === null) continue;
    if (typeof raw[k] !== 'number' || !Number.isFinite(raw[k])) { count.dropped++; continue; }
    out[k] = clamp(raw[k], lo, hi);
  }
  return out;
}
/** A body's light as chosen, or null: `sources` what it may be. */
export function cleanLight(raw, sources, count = { dropped: 0 }) {
  if (!isObj(raw)) return null;
  const out = {};
  if (sources.includes(raw.source)) out.source = raw.source;
  else if (raw.source !== undefined) count.dropped++;
  Object.assign(out, numbers(raw, ANGLES, count));
  return Object.keys(out).length ? out : null;
}
function cleanOwn(raw, count) {
  if (!isObj(raw)) { count.dropped++; return null; }
  const out = numbers(raw, KEPT, count);
  if (isObj(raw.hold) && Number.isFinite(raw.hold.yaw) && Number.isFinite(raw.hold.pitch)) out.hold = { yaw: clamp(raw.hold.yaw, -720, 720), pitch: clamp(raw.hold.pitch, -90, 90) };
  if (typeof raw.shown === 'boolean') out.shown = raw.shown;
  if (typeof raw.look === 'string' && LOOK.test(raw.look)) out.look = raw.look;
  const light = cleanLight(raw.light, OWN_LIGHTS, count);
  if (light) out.light = light;
  return Object.keys(out).length ? out : null;
}
/** The bodies of the system with numbers of their own in a zone, or null for none. */
function cleanBodies(raw, count) {
  if (!isObj(raw)) return null;
  const bodies = {};
  for (const [b, own] of Object.entries(raw)) {
    if (!BODY.test(b) || Object.keys(bodies).length >= MOST) { count.dropped++; continue; }
    const o = cleanOwn(own, count);
    if (o) bodies[b] = o;
  }
  return Object.keys(bodies).length ? bodies : null;
}
function cleanAdded(id, raw, count) {
  if (!isObj(raw)) { count.dropped++; return null; }
  const out = { name: typeof raw.name === 'string' && NAME.test(raw.name) && !/\.(png|jpe?g|fbx|dds|tga)$/i.test(raw.name) ? raw.name : id.slice(id.indexOf(':') + 1), yaw: 0, pitch: 0, size: 1, distance: 1000 };
  Object.assign(out, numbers(raw, ADDED_RANGE, count));
  if (typeof raw.look === 'string' && LOOK.test(raw.look)) out.look = raw.look;
  const light = cleanLight(raw.light, SPACE_LIGHTS, count);
  if (light) out.light = light;
  return out;
}

/**
 * The `zoneWays` of a file of choices or of the game's file made safe: numbers held to their ranges, short plain words, nothing
 * else, and no record at all for a zone left as SWG has it. `count` counts what was dropped.
 */
export function cleanZoneWays(raw, count = { dropped: 0 }) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [zone, z] of Object.entries(raw)) {
    if (!ZONE.test(zone) || !isObj(z)) { count.dropped++; continue; }
    const r = {};
    if (z.way === 'system' || z.way === 'orbit') r.way = z.way;
    if (typeof z.world === 'string' && /^[a-z0-9_]{1,40}$/.test(z.world)) r.world = z.world;
    if (z.sunInGame === true) r.sunInGame = true;
    if (isObj(z.pairs)) {
      const pairs = {};
      for (const [p, b] of Object.entries(z.pairs)) {
        if (PLACE.test(p) && p.startsWith(zone + ':') && typeof b === 'string' && (b === '' || BODY.test(b))) pairs[p] = b;
        else count.dropped++;
      }
      if (Object.keys(pairs).length) r.pairs = pairs;
    }
    const system = isObj(z.system) ? cleanBodies(z.system.bodies, count) : null;
    if (system) r.system = { bodies: system };
    if (isObj(z.orbit)) {
      const o = numbers(z.orbit, ORBIT_RANGE, count);
      if (z.orbit.moons === false) o.moons = false;
      if (Array.isArray(z.orbit.bring)) {
        const bring = [...new Set(z.orbit.bring.filter((p) => typeof p === 'string' && PLACE.test(p) && p.startsWith(zone + ':')))];
        if (bring.length) o.bring = bring;
      }
      const bodies = cleanBodies(z.orbit.bodies, count);
      if (bodies) o.bodies = bodies;
      if (Object.keys(o).length) r.orbit = o;
    }
    if (Array.isArray(z.hide)) {
      const hide = [...new Set(z.hide.filter((p) => typeof p === 'string' && PLACE.test(p) && p.startsWith(zone + ':')))];
      if (hide.length) r.hide = hide;
    }
    if (isObj(z.added)) {
      const added = {};
      for (const [p, b] of Object.entries(z.added)) {
        if (!PLACE.test(p) || !p.startsWith(zone + ':') || Object.keys(added).length >= MOST) { count.dropped++; continue; }
        const a = cleanAdded(p, b, count);
        if (a) added[p] = a;
      }
      if (Object.keys(added).length) r.added = added;
    }
    if (isObj(z.sun)) {
      const s = numbers(z.sun, { yaw: [-720, 720], pitch: [-90, 90], brightness: [0, 8] }, count);
      if (typeof z.sun.colour === 'string' && COLOUR.test(z.sun.colour)) s.colour = z.sun.colour.toLowerCase();
      if (Object.keys(s).length) r.sun = s;
    }
    if (Object.keys(r).length) out[zone] = r;
  }
  return out;
}

/** Whether SWG's own placements are put away in a sky nobody has said a word about, on the page and in every player's game alike: they are, by the owner's word (29 December). */
export const SWG_AWAY_START = true;
/**
 * The switch for SWG's own placements (`swgAway` in the owner's file of choices and in the game's), made safe: `all`, every sky's,
 * only where it is not what every sky starts as (`SWG_AWAY_START`); `skies`, one sky's own word over it, a ground's by its sky's id
 * and a zone's by its own. Null where nothing was said.
 */
export function cleanSwgAway(raw, count = { dropped: 0 }) {
  if (!isObj(raw)) return null;
  const all = typeof raw.all === 'boolean' ? raw.all : SWG_AWAY_START;
  const out = all === SWG_AWAY_START ? {} : { all };
  if (isObj(raw.skies)) {
    const skies = {};
    for (const [id, on] of Object.entries(raw.skies)) {
      if (!/^[a-z0-9_]{1,40}$/.test(id) || typeof on !== 'boolean') count.dropped++;
      else if (on !== all) skies[id] = on;
    }
    if (Object.keys(skies).length) out.skies = skies;
  }
  return Object.keys(out).length ? out : null;
}
/** Whether a sky's own placements of SWG's are put away; asked of no sky in particular (''), whether every sky's are. */
export const swgIsAway = (away, sky) => away?.skies?.[sky] ?? away?.all ?? SWG_AWAY_START;

/** SWG's pictures of ships among the pictures it hangs in a ground's sky. */
const SHIPS = new Set(['cels_star_destroyer', 'cels_moncal_cruiser']);
/**
 * Whether a place of a ground's sky that no body of its star system stands in goes with the switch, by its slot and its picture:
 * a moon or a picture of one does. A sun never does, nor a place of the owner's own, nor a ship, which stands over the fight under it
 * and is no body of a system.
 */
export const swgTakes = (slot, picture) => (slot === 'moon' || slot === 'moon2' || slot === 'celestial') && !SHIPS.has(picture);

/**
 * Which of a zone's places are SWG's alone, and so go with the switch: those no body of the zone's star system stands for. The
 * world the zone hangs over is never one of them, whatever it is paired with, and neither is a body of a zone of the owner's own.
 */
export function swgAlone(places, pairs, planet) {
  return places.filter((p) => !p.own && !pairs.get(p.id) && p.id.slice(p.id.indexOf(':') + 1).replace(/#\d+$/, '') !== `planet_${planet}`).map((p) => p.id);
}

// ---------------------------------------------------------------------------------------------
// where the system stands in the zone

/** The system's body in the record: a pair's or a group's member by its number (`body#2`). */
export const ownKeyOf = (body, nth = 0) => (nth ? `${body}#${nth}` : body);

/** Draw orders only: the system's bodies are always behind SWG's, whose distances are made-up numbers, nearest last among themselves. */
export const SYSTEM_FROM = 2e7;
export const PER_AU = 1e6;

const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const unit = (v) => { const l = Math.sqrt(dot(v, v)) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
/** `v` made square to the unit `n`, a unit; the axis least along `n` where they are one line. */
function squareTo(v, n) {
  const d = dot(v, n);
  const out = { x: v.x - d * n.x, y: v.y - d * n.y, z: v.z - d * n.z };
  if (dot(out, out) > 1e-12) return unit(out);
  return squareTo(Math.abs(n.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }, n);
}

/**
 * The turn from the ground's sky into the zone's, nine numbers row after row: the system's sun (`from`, as the ground sees it)
 * onto the zone's (`sun`), and the pole of the world's own orbit as near straight up as that leaves it.
 */
export function zoneTurn(M, st, sun) {
  const c = 3 * (M.casterJ >= 0 ? M.casterJ : 0);
  const s = unit({ x: st.dir[c], y: st.dir[c + 1], z: st.dir[c + 2] });
  const y = 9 * (M.yearOf && M.yearOf[M.worldI] >= 0 ? M.yearOf[M.worldI] : 0) + 6;
  const B = st.basis || M.basis, R = st.R;
  const pole = {
    x: R[0] * B[y] + R[1] * B[y + 1] + R[2] * B[y + 2],
    y: R[3] * B[y] + R[4] * B[y + 1] + R[5] * B[y + 2],
    z: R[6] * B[y] + R[7] * B[y + 1] + R[8] * B[y + 2],
  };
  const S = unit(sun);
  const p = squareTo(pole, s), P = squareTo({ x: 0, y: 1, z: 0 }, S);
  const q = cross(s, p), Q = cross(S, P);
  const out = new Float64Array(9);
  const a = [S, P, Q], b = [s, p, q];
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 3; k++) {
      let v = 0;
      for (let n = 0; n < 3; n++) v += (r === 0 ? a[n].x : r === 1 ? a[n].y : a[n].z) * (k === 0 ? b[n].x : k === 1 ? b[n].y : b[n].z);
      out[3 * r + k] = v;
    }
  }
  return out;
}
const turned = (Q, a, o) => ({ x: Q[0] * a[o] + Q[1] * a[o + 1] + Q[2] * a[o + 2], y: Q[3] * a[o] + Q[4] * a[o + 1] + Q[5] * a[o + 2], z: Q[6] * a[o] + Q[7] * a[o + 1] + Q[8] * a[o + 2] });

/** A way of the ground's sky (a belt's nearest stretch, its pole, straight up) as the zone has it. */
export const turnWay = (Q, v) => turned(Q, [v.x, v.y, v.z], 0);

/** The three columns of a pose (the look's x, its axis, its meridian) turned by `deg` about `axis` (a unit). */
function turnPose(pose, axis, deg) {
  if (!deg) return;
  const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
  for (let k = 0; k < 3; k++) {
    const v = { x: pose[3 * k], y: pose[3 * k + 1], z: pose[3 * k + 2] };
    const d = dot(axis, v), x = cross(axis, v);
    pose[3 * k] = v.x * c + x.x * s + axis.x * d * (1 - c);
    pose[3 * k + 1] = v.y * c + x.y * s + axis.y * d * (1 - c);
    pose[3 * k + 2] = v.z * c + x.z * s + axis.z * d * (1 - c);
  }
}
/** A size across (degrees) seen from `times` as far. */
const sizeAt = (deg, times) => Math.min(170, (2 * Math.atan(Math.tan((Math.min(170, deg) * DEG) / 2) / times)) / DEG);

/** The way toward what lights a body by its chosen light, or null for the zone's own sun (`places.js`' `placeLight` says the same to the page). */
export function lightWay(light, dir, look) {
  if (light?.source !== 'fixed' && light?.source !== 'painted') return null;
  return placeLight(null, { light }, null, null, look, dir).dir;
}

/**
 * Every body of the zone's star system, where it stands in the zone. `o`: the system's id, its compiled model `M` seen from the
 * world the zone hangs over and its state `st` at the moment (`skyAt`), each item's pose and drawn size at that moment (`poses`,
 * `sizes`, `spins` in degrees a real day: `bodyPose.ts`), `sun` the way toward the zone's sun, the zone's own places (`pairsOf`),
 * the zone's `record`, and `lookOf(item)`, the look an item wears on the ground.
 *
 * Answers `turn` (the system's turn), `pairs`, and `bodies`: one for each planet, moon, station, comet and belt of the system,
 * the suns left out (the zone has its own). `pair` is the place of SWG's that stands for it already ('' for none), `shown`
 * whether it hangs here, `ground` whether the ground's sky draws it, `own` its numbers of its own, `tied` what each number is
 * where it is tied; and the row the zone hangs: way, size, order, look, pose, light. A belt has no row, only its body.
 */
export function zoneBodies(o) {
  const { system, M, st, poses, sizes, spins } = o;
  const record = o.record || {};
  const owns = record.system?.bodies || {};
  const pairs = pairsOf(system, M.sys, o.places || [], record.pairs || null);
  const placeOf = new Map();
  for (const [place, body] of pairs) if (body) placeOf.set(body, place);
  const Q = zoneTurn(M, st, o.sun);
  const worldAt = new Map();
  for (const g of M.sys.grounds || []) if (!g.copy && g.body && !worldAt.has(g.body)) worldAt.set(g.body, planetOfWorld(g.world));
  const T = st.T;
  const bodies = [];
  const nth = new Map();
  for (let j = 0; j < M.items.length; j++) {
    const it = M.items[j], b = M.sys.bodies[it.body];
    if (M.itemStar[j] || M.itemSheet?.[j]) continue;
    let n = 0;
    if (b.kind === 'group') { n = (nth.get(b.id) || 0) + 1; nth.set(b.id, n); }
    const key = ownKeyOf(b.id, n);
    const own = owns[key] || {};
    const pair = n ? '' : placeOf.get(b.id) || '';
    const belt = b.kind === 'belt';
    const ground = belt ? b.drawn !== false : !!M.itemDrawn[j] && !(it.place && M.hidden.has(it.place));
    const body = {
      id: `system:${system}:${key}`, key, i: it.body, j, name: it.name || b.name || b.id, kind: b.kind === 'group' ? 'moon' : b.kind, belt,
      world: n ? '' : worldAt.get(b.id) || '', pair, ground, shown: !pair && (own.shown ?? ground), own, tied: null, row: null,
    };
    bodies.push(body);
    if (belt) continue;
    const at = turned(Q, st.dir, 3 * j);
    const tiedLook = o.lookOf ? o.lookOf(it) || '' : it.look || '';
    const spin = spins ? spins[j] / 86400 : 0;
    const from = yawPitchOf(at);
    const times = own.distance ?? 1;
    // (farther is smaller only while the size is the system's: one set by hand stays, and the distance then says what stands before what)
    body.tied = { yaw: from.yaw, pitch: from.pitch, size: sizeAt(sizes[j], times), look: tiedLook, spin };
    const dir = own.hold ? skyDirection(own.hold.yaw, own.hold.pitch) : own.across || own.up ? offsetDir(at, own.across || 0, own.up || 0) : at;
    const pose = new Float64Array(9);
    for (let k = 0; k < 3; k++) { const v = turned(Q, poses, 9 * j + 3 * k); pose[3 * k] = v.x; pose[3 * k + 1] = v.y; pose[3 * k + 2] = v.z; }
    // its own day's turn at the moment it is hung, and the owner's: about its axis; then his lean, about the line to the eye
    const day = spins ? (T * spins[j]) / 360 : 0;
    const axis = { x: pose[3], y: pose[4], z: pose[5] };
    turnPose(pose, axis, 360 * (day - Math.floor(day)) + (own.turn || 0));
    turnPose(pose, { x: -dir.x, y: -dir.y, z: -dir.z }, own.tilt || 0);
    const light = own.light?.source && own.light.source !== 'star' ? lightWay(own.light, dir, o.lookById ? o.lookById(own.look || tiedLook) : null) : turned(Q, st.light, 3 * j);
    body.row = {
      id: body.id, name: body.name, world: body.world, kind: body.kind,
      dir, size: own.size ?? body.tied.size, distance: SYSTEM_FROM + PER_AU * st.dist[j] * times,
      look: own.look || tiedLook, place: own.look ? '' : it.place || '', colour: '#8f8a84',
      tilt: 0, turn: 0, spin: own.spin ?? spin, pose, brightness: Math.min(own.brightness ?? 1, OWN_RANGE.brightness[1]), light,
    };
  }
  return { turn: Q, pairs, bodies };
}

/**
 * A body the owner added to one of SWG's zones, as the zone hangs it (`added`'s record: its numbers whole). `below` the ground worlds
 * the zone is the space of, by their ids and names: one added under a world's name is that world's body, so a landing can choose it.
 */
export function addedRow(id, a, look = null, below = []) {
  const dir = skyDirection(a.yaw, a.pitch);
  const world = below.find((w) => plainName(w.name) === plainName(a.name))?.id ?? '';
  return {
    id, name: a.name, world, kind: 'moon', dir, size: a.size, distance: a.distance, look: a.look || '', place: id, colour: '#8f8a84',
    tilt: a.tilt ?? 0, turn: a.turn ?? 0, spin: a.spin ?? 0, pose: null, brightness: a.brightness ?? 1, light: lightWay(a.light, dir, look),
  };
}

/**
 * The system's belts as a zone wants them: its model with each belt shown, worn and lit as the zone's `bodies` say (`zoneBodies`' or
 * `makeOrbit`'s, whose belts carry what is their own), and that model's kit (`beltSky.ts`). Null for none.
 */
export function zoneBeltKit(M, bodies) {
  const mine = new Map(bodies.filter((b) => b.belt).map((b) => [b.i, b]));
  if (![...mine.values()].some((b) => b.shown)) return null;
  const list = M.sys.bodies.map((b, i) => {
    const z = mine.get(i);
    return z ? { ...b, drawn: z.shown, look: z.own.look || b.look, brightness: Math.min((b.brightness ?? 1) * (z.own.brightness ?? 1), BELT_OWN[1]) } : b;
  });
  const model = { ...M, sys: { ...M.sys, bodies: list } };
  const beltKit = beltKitOf(model);
  return beltKit.count ? { model, beltKit } : null;
}

/** The system's belts in a zone that stands still: the same numbers the ground's band is drawn from, turned as the bodies are. Null for none. */
export function zoneBelts(M, st, Q, bodies) {
  const kit = zoneBeltKit(M, bodies);
  if (!kit) return null;
  const beltKit = kit.beltKit;
  const belts = new Float64Array(BELT_STRIDE * beltKit.count);
  const beltCount = beltsInto(kit.model, st, beltKit, belts);
  for (let k = 0; k < beltCount; k++) {
    for (const o of [0, 3, 8]) {
      const v = turned(Q, belts, k * BELT_STRIDE + o);
      belts[k * BELT_STRIDE + o] = v.x;
      belts[k * BELT_STRIDE + o + 1] = v.y;
      belts[k * BELT_STRIDE + o + 2] = v.z;
    }
  }
  return { beltKit, belts, beltCount };
}

/** The name of the body that stands before `row` and covers the whole of it, the nearest of them, or '': `others` what else hangs, each with its way, its size and its order's distance. */
export function coveredBy(row, others) {
  let name = '', near = Infinity;
  for (const p of others) {
    if (p.id === row.id || !(p.distance < row.distance) || p.distance >= near) continue;
    const c = dot(unit(p.dir), unit(row.dir));
    if (Math.acos(clamp(c, -1, 1)) / DEG + row.size / 2 <= p.size / 2) { name = p.name; near = p.distance; }
  }
  return name;
}

/** A plain ball's colour for a look that is not ready to be drawn: its own first colours together, tinted as its ground is. */
export function plainColour(look) {
  const hex = (s) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16) / 255);
  const said = Object.values(isObj(look?.generated?.dials) ? look.generated.dials : {}).filter((v) => typeof v === 'string' && COLOUR.test(v)).slice(0, 4).map(hex);
  if (!said.length) return '#8f8a84';
  const t = typeof look.layers?.surface?.tint === 'string' && COLOUR.test(look.layers.surface.tint) ? hex(look.layers.surface.tint) : [1, 1, 1];
  return '#' + [0, 1, 2].map((k) => Math.round(clamp((said.reduce((n, c) => n + c[k], 0) / said.length) * t[k], 0, 1) * 255).toString(16).padStart(2, '0')).join('');
}
