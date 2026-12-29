// A space zone on the space body viewer's page: how what is kept of it is changed (`zoneWays.js` says what a zone's record holds), and
// what the page reads of it (`zoneSums`: where everything stands and what each body is called), worked out by the very sums the game
// calls. Every function that changes something touches one zone's record and nothing else: a zone's numbers follow its star system
// or are its own, and none of them is ever written back to a system or to a ground.
//
// No page is touched here, so the node test runs the page's own way through a zone (`tools/swg/tests/zoneWays.test.ts`).

import {
  ORBIT_START, OWN_START, addedRow, cleanSwgAway, cleanZoneWays, pairsOf, planetOfWorld, swgAlone, swgIsAway, turnWay, worldOver, worldsUnder, zoneBelts, zoneBodies,
} from '../src/sky/system/zoneWays.js';
import { makeOrbit, orbitStep, readTied } from '../src/sky/system/zoneOrbit.ts';
import { effective, skyDirection, yawPitchOf } from '../src/sky/system/places.js';
import { makeSkyState, realDays, skyAt } from '../src/sky/system/system.js';
import { modelPoseOf } from '../src/sky/system/bodyPose.ts';
import { MOTION_TUNE } from '../src/sky/system/skyMotion.ts';
import { beltNormal, beltStretch, zoneRowsFor, zoneSunKey } from '../src/sky/look/skyList.ts';

// ---------------------------------------------------------------------------------------------
// what is kept of a zone, changed

/** One zone's record changed by `fn` and made safe; a zone left as SWG has it keeps none. */
export function changeZone(ways, zone, fn) {
  const record = JSON.parse(JSON.stringify(ways[zone] || {}));
  fn(record);
  const made = cleanZoneWays({ [zone]: record })[zone];
  if (made) ways[zone] = made;
  else delete ways[zone];
}

/** The bodies' own numbers of the way a zone is filled by: true orbit has its own, apart from those of a zone hung round SWG's bodies. */
export const ownBodies = (record) => (record?.way === 'orbit' ? record.orbit?.bodies : record?.system?.bodies) || {};

/** What of a system's body in a zone can follow the system or be its own: `hold` is the place it is held still at. */
export const TIES = ['across', 'up', 'hold', 'size', 'distance', 'tilt', 'turn', 'spin', 'brightness', 'look', 'light'];

/** A number (or the look, the light, the place it is held at) of a system's body made its own in a zone; null ties it again, and so does what it is where it is tied, for a number that starts from one (`OWN_START`). */
export function setOwn(ways, zone, key, field, value) {
  changeZone(ways, zone, (r) => {
    const own = (((r[r.way === 'orbit' ? 'orbit' : 'system'] ||= {}).bodies ||= {})[key] ||= {});
    const tied = value === null || value === undefined || (OWN_START[field] !== undefined && Math.abs(value - OWN_START[field]) < 1e-9);
    if (tied) delete own[field];
    else own[field] = value;
    // (held still, it is where it is held: how far it stood from the system's place says nothing more)
    if (field === 'hold' && !tied) { delete own.across; delete own.up; }
  });
}

/** How many of a body's numbers are the zone's own, and of all a zone's. */
export const untied = (own) => TIES.reduce((n, k) => n + (own[k] === undefined ? 0 : 1), 0);
export const ownCount = (record) => Object.values(ownBodies(record)).reduce((n, own) => n + untied(own), 0);
/** Every number of the zone's system tied to it again. Which bodies hang here stays as chosen: that is no number of theirs. */
export function tieAll(ways, zone) {
  changeZone(ways, zone, (r) => { for (const own of Object.values(ownBodies(r))) for (const k of TIES) delete own[k]; });
}
/** A look that is gone leaves no zone: a body that wore it follows its system's again, whichever way the zone is filled now. */
export function forgetLook(ways, look) {
  for (const zone of Object.keys(ways)) changeZone(ways, zone, (r) => { for (const w of [r.system, r.orbit]) for (const own of Object.values(w?.bodies || {})) if (own.look === look) delete own.look; });
}

/** Which body of the system a place of the zone stands for ('' for none), kept only where that is not what it stands for with no word of the owner's. */
export function setPair(ways, zone, place, body, { system, sys, places }) {
  changeZone(ways, zone, (r) => {
    const pairs = (r.pairs ||= {});
    // (a body has one place: another the owner gave it to lets go of it)
    if (body) for (const [p, b] of Object.entries(pairs)) if (b === body) delete pairs[p];
    delete pairs[place];
    if ((pairsOf(system, sys, places, pairs).get(place) || '') !== body) pairs[place] = body;
  });
}

const kept = (list, place, on) => [...(list || []).filter((p) => p !== place), ...(on ? [place] : [])];
/** A body of the owner's own put out of the zone's sky for now, or back in it. */
function setHidden(ways, zone, place, on) {
  changeZone(ways, zone, (r) => { r.hide = kept(r.hide, place, on); });
}
/** One of SWG's bodies brought back into a zone in true orbit, or put out of it again. */
function setBrought(ways, zone, place, on) {
  changeZone(ways, zone, (r) => { (r.orbit ||= {}).bring = kept(r.orbit.bring, place, on); });
}
/** A body taken away for good leaves nothing of itself in its zone's record. */
export function forgetPlace(ways, zone, place) {
  changeZone(ways, zone, (r) => { r.hide = kept(r.hide, place, false); if (r.pairs) delete r.pairs[place]; });
}

/** Numbers of a zone's true orbit set, each `null` (or where it starts) for its start: a height's start is the true one, which is no number of the record's. */
export function setOrbit(ways, zone, numbers) {
  changeZone(ways, zone, (r) => {
    const o = (r.orbit ||= {});
    for (const [k, v] of Object.entries(numbers)) {
      if (v === null || v === undefined || v === ORBIT_START[k] || (k === 'moons' && v !== false)) delete o[k];
      else o[k] = v;
    }
  });
}

/** Every zone of `zones` filled one way ('swg', 'system' or 'orbit'), each with the numbers it has for that way. */
export function setEveryWay(ways, zones, way) {
  for (const zone of zones) changeZone(ways, zone, (r) => { r.way = way; });
}

/** SWG's own placements put away in one sky, or shown there again; and in every sky, which takes back every sky's own word. Null for none put away. */
export const setSkyAway = (away, sky, on) => cleanSwgAway({ ...away, skies: { ...away?.skies, [sky]: on } });
export const setAllAway = (on) => cleanSwgAway({ all: on });

/**
 * The zones' records as Save to game's writer reads them (`gameBodies.mjs`' `zoneWaysForGame`): each with the bodies the owner
 * added to that zone of SWG's, their numbers whole, and what he moved of its sun. A zone of his own sends its bodies and its sun
 * as such zones always have (`addedZones`), so only its record goes here.
 */
export function waysForWriter({ ways, places, edits, uses, suns, ownZones, nameOf }) {
  const out = JSON.parse(JSON.stringify(ways || {}));
  for (const p of places) {
    if (!p.space || !p.added || p.unplaced || ownZones[p.zone]) continue;
    const e = effective(p, edits);
    const a = { name: nameOf(p), yaw: e.yaw, pitch: e.pitch, size: e.size, distance: e.distance };
    for (const k of ['tilt', 'turn', 'spin']) if (e[k]) a[k] = e[k];
    if (e.brightness !== 1) a.brightness = e.brightness;
    if (e.light.source !== 'zone-sun') a.light = { ...e.light };
    if (uses[p.id]) a.look = uses[p.id];
    ((out[p.zone] ||= {}).added ||= {})[p.id] = a;
  }
  for (const [zone, z] of Object.entries(out)) if (!ownZones[zone] && suns[zone]?.sun) z.sun = { ...suns[zone].sun };
  return out;
}

// ---------------------------------------------------------------------------------------------
// what the page reads of a zone

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * What the page reads of its zones. `page` is what the page hands in: its `state` (the choices, the places, the clock), and
 *   systemList(), starOf(id), starModel(id, world), starApplied(id)  the star systems, one as its world sees it, and whether the
 *                 game has it (applied, or previewed here)
 *   motionOf(id, world)  the system's sky in motion as that world has it (`SkyMotion`), or null
 *   spaceOfWorld(world), worldsOf(zone)  the zone a world is paired with, and the worlds ({ id, name }) of a zone
 *   sunSet(zone)  the zone's sun as SWG has it or he moved it
 *   settingsOf(place), hangs(place), loreName(id)  a place's numbers as drawn, whether it has somewhere to hang, its name in the lore
 *   gameLookOf(place, look), wornLookId(id), placeLookId(place), gamePresetLookId(kind), wornLook(place)  whose look is worn
 *
 * A zone (`zoneNow`) is: its `record`, its `places`, those `hide` puts away, the ground worlds it may hang `under` and the one it is
 * `over`, the `way` it is filled; and with a system `at` (`zoneBodies`' or `makeOrbit`'s answer), the bodies that are the zone's to
 * show by id (`ids`, none while it is as SWG has it), and which of them each of the zone's own places stands for (`byPair`). Of
 * SWG's own bodies: those `alone` that no body of the system stands for, which the switch puts away; those that do not hang now
 * (`gone`), and of these those the list still names (`left`). In true orbit besides, the `orbit` record at the page's hour and the
 * `motion` it is stepped from.
 */
export function zoneSums(page) {
  const { state } = page;
  /** A body of the zone as the pairing reads it: SWG's by the table, one of the owner's by its name. */
  const pairPlace = (p) => (p.invented ? { id: p.id, own: true, name: state.added.places.find((q) => q.id === p.id)?.what || p.what } : { id: p.id });
  /** The look a body of a system wears on the ground, as the game has it. */
  const lookOnGround = (it) => { const l = page.gameLookOf(it.place, it.look); return (l && page.wornLookId(l)) || ''; };
  const lookById = (id) => state.looks[id] || null;

  /** The zones as last worked out, each until something is changed or the moment moves, and the belts' kit each was last drawn with. */
  const zones = { key: '', made: new Map(), kits: new Map() };
  function zoneNow(zone) {
    const key = `${state.sysRev}|${state.zoneT}`;
    if (zones.key !== key) { zones.key = key; zones.made.clear(); }
    let z = zones.made.get(zone);
    if (!z) zones.made.set(zone, (z = workOut(zone)));
    if (z.orbit) stepTo(z);
    return z;
  }
  function workOut(zone) {
    const record = state.zoneWays[zone] || {}, own = !!state.added.zones[zone];
    const places = state.places.filter((q) => q.zone === zone && !q.stand && !q.unplaced);
    const under = worldsUnder(zone, page.systemList().map((id) => [id, page.starOf(id)]).filter(([, s]) => s?.version === 2), page.spaceOfWorld);
    const over = worldOver(under, record.world);
    const z = {
      zone, record, places, hide: new Set(record.hide || []), under, over, way: 'swg', M: null, st: null, at: null, ids: new Map(), byPair: new Map(), belts: null, hung: null,
      alone: [], gone: new Set(), left: new Set(), orbit: null, motion: null, made: null, day: { count: Number.NaN },
    };
    if (!over) return z;
    const here = places.filter((p) => !z.hide.has(p.id));
    const motion = record.way === 'orbit' ? page.motionOf(over.system, over.world) : null;
    if (motion && motion.version === 2 && motion.casterJ >= 0) {
      const its = here.filter((p) => own || !p.invented).map(pairPlace);
      const below = page.worldsOf(zone);
      const added = here.filter((p) => !own && p.invented).map((p) => addedRow(p.id, { ...page.settingsOf(p), name: pairPlace(p).name || p.id }, lookById(page.placeLookId(p.id)), below));
      const made = makeOrbit({ system: over.system, motion, record, places: its, added, lookOf: lookOnGround, lookAt: (place) => page.placeLookId(place) || '', lookById });
      Object.assign(z, { way: 'orbit', orbit: made.orbit, motion, made, M: motion.model, st: motion.state, at: { turn: made.orbit.turn, pairs: made.pairs, bodies: made.bodies }, belts: made.belts, gone: made.gone });
      for (const b of made.bodies) { z.ids.set(b.id, b); if (b.pair) z.byPair.set(b.pair, b); }
      z.alone = swgAlone(its, made.pairs, over.planet);
      for (const id of z.alone) if (z.gone.has(id)) z.left.add(id);
      sameKit(z);
      return z;
    }
    const M = (z.M = page.starModel(over.system, over.world).model);
    const st = (z.st = skyAt(M, state.zoneT, makeSkyState(M)));
    const mp = modelPoseOf(M, st, MOTION_TUNE.distanceSize), sun = page.sunSet(zone);
    const at = (z.at = zoneBodies({
      system: over.system, M, st, poses: mp.poses, sizes: mp.sizes, spins: mp.kit.spinDeg, sun: skyDirection(sun.yaw, sun.pitch), record,
      places: here.map(pairPlace), lookOf: lookOnGround, lookById,
    }));
    for (const b of at.bodies) if (b.pair) z.byPair.set(b.pair, b);
    z.alone = swgAlone(here.map(pairPlace), at.pairs, over.planet);
    if (page.starApplied(over.system) && swgIsAway(state.swgAway, zone)) for (const id of z.alone) { z.gone.add(id); z.left.add(id); }
    if (record.way !== 'system') return z;
    z.way = 'system';
    for (const b of at.bodies) z.ids.set(b.id, b);
    z.belts = zoneBelts(M, st, at.turn, at.bodies);
    sameKit(z);
    return z;
  }
  /** The band reads its looks again for a new kit: one that says the same is the one it has. */
  function sameKit(z) {
    const was = zones.kits.get(z.zone);
    if (was && z.belts && JSON.stringify(was) === JSON.stringify(z.belts.beltKit)) z.belts.beltKit = was;
    zones.kits.set(z.zone, z.belts?.beltKit);
  }
  /** A zone in true orbit at the hour the page shows: the play area's, whatever place the zone was moved to. On a running clock it goes by tenths of a second. */
  function stepTo(z) {
    const count = z.motion.countOf(realDays(state.live ? Math.floor(Date.now() / 100) * 100 : state.realT));
    if (count === z.day.count) return;
    z.day.count = count;
    orbitStep(z.orbit, z.day);
    readTied(z.made);
    z.hung = null;
  }

  /** The zone's sun as it stands: in true orbit its system's star, where that is at this hour; its colour and strength are the zone's in every way. */
  function zoneSun(zone) {
    const set = page.sunSet(zone), o = zoneNow(zone).orbit;
    return o ? { ...set, ...yawPitchOf({ x: o.sun[0], y: o.sun[1], z: o.sun[2] }) } : set;
  }
  /** The body of the zone's system a pick is, or stands for; null for none. */
  const zoneBodyOf = (p) => p.zoneBody || (p.zoneSun ? null : zoneNow(p.zone).byPair.get(p.id)) || null;
  /** The body of the zone's system one of the zone's own places stands for, as the system has it: the world under the zone among them, which hangs in no ground's sky. */
  const pairedIn = (p) => { const z = zoneNow(p.zone), id = z.at?.pairs.get(p.id); return (id && z.over.sys.bodies.find((x) => x.id === id)) || null; };
  /** The look a system's body has in the system, which its look in a zone is tied to. */
  const tiedLookOf = (p) => (p.zoneBody.belt ? zoneNow(p.zone).M.sys.bodies[p.zoneBody.i].look : p.zoneBody.tied.look) || null;
  /**
   * The id a pick goes by in the zone as it is filled now: a place of SWG's that true orbit has its system's body for is that body,
   * and a body of the system that hangs here no more is the place that stands for it. Itself in every other case.
   */
  function hungAs(zone, id) {
    const z = zoneNow(zone);
    // (what is gone and not in the list stands for a body of the system, or is the world the zone hangs over)
    if (z.orbit && z.gone.has(id) && !z.left.has(id)) { const key = z.at.pairs.get(id) || z.over.body; return z.at.bodies.find((b) => b.key === key)?.id ?? id; }
    const at = z.ids.get(id);
    if (at?.pair) return at.pair;
    if (at || !z.at || !String(id).startsWith('system:')) return id;
    const body = String(id).split(':')[2];
    return [...z.at.pairs].find(([p, b]) => b === body && !z.gone.has(p))?.[0] ?? id;
  }
  /** A zone's sun, or a body of its system, as a place of the moment (never saved); null where there is none now. */
  function zonePlaceNow(zone, id) {
    const place = (more, swg) => ({
      id, zone, space: true, picture: null, what: '', invented: true, cycle: 0, pdir: 1, fields: [], from: {}, ...more,
      swg: { size: 1, yaw: 0, pitch: 0, distance: 1e9, tilt: 0, spin: 0, light: { source: 'zone-sun', azimuth: 150, elevation: 25 }, brightness: 1, ...swg },
    });
    if (id === zoneSunKey(zone)) {
      const s = zoneSun(zone);
      return state.skies.has(zone) ? place({ kind: 'sun', zoneSun: true, label: 'The sun', shortLabel: 'The sun' }, { size: 12, yaw: s.yaw, pitch: s.pitch, brightness: s.brightness }) : null;
    }
    const b = zoneNow(zone).ids.get(id);
    if (!b || b.pair) return null;
    const more = { kind: b.belt ? 'belt' : 'body', systemBody: true, zoneBody: b, itemIndex: b.j, label: b.name, shortLabel: b.name, lookId: null };
    if (b.belt) return place(more, {});
    return place({ ...more, lookId: (b.row.look && page.wornLookId(b.row.look)) || page.gamePresetLookId(b.kind) }, { ...yawPitchOf(b.row.dir), size: b.row.size, distance: b.row.distance, brightness: b.row.brightness });
  }
  /** What a body of a zone is called: the owner's by his word, SWG's by the body it stands for, else by the lore's name for it. */
  function zoneNameOf(p) {
    if (p.zoneSun || p.zoneBody) return p.shortLabel;
    const own = p.added && state.added.places.find((q) => q.id === p.id);
    if (own) return own.what;
    const b = pairedIn(p);
    if (b) return b.name;
    const lore = page.loreName(p.id);
    if (lore && !/^unnamed/i.test(lore)) return lore;
    if (p.invented) return p.shortLabel;
    if (!/_moon/.test(p.id)) return capital(p.shortLabel.replace(/^planet_/, '').replace(/_/g, ' '));
    const moons = zoneNow(p.zone).places.filter((q) => !q.invented && /_moon/.test(q.id) && !pairedIn(q));
    return moons.length > 1 ? `Unnamed moon ${moons.indexOf(p) + 1}` : 'Unnamed moon';
  }
  function zoneKindOf(p) {
    if (p.zoneSun) return 'star';
    const b = p.zoneBody || pairedIn(p);
    if (b) return b.kind;
    return p.invented ? kindOfLook(state.looks[page.wornLook(p)]) : /_moon/.test(p.id) ? 'moon' : 'planet';
  }
  /**
   * The bodies a zone's sky is built of: SWG's and the owner's but those put away, and its system's that hang in it, each under its
   * name; in true orbit the world first. A belt is no body: the night's band draws it.
   */
  function zonePlacesOf(zone) {
    const z = zoneNow(zone);
    const its = z.places.filter((p) => !z.hide.has(p.id) && !z.gone.has(p.id) && page.hangs(p)).map((p) => ({ ...p, shortLabel: zoneNameOf(p) }));
    const system = [...z.ids.values()].filter((b) => b.shown && !b.belt).map((b) => zonePlaceNow(zone, b.id));
    return z.orbit ? [...system, ...its] : [...its, ...system];
  }
  /** What a zone's sky on show was built of: when it is another, the view is built again. */
  const itemsKeyOf = (zone) => zonePlacesOf(zone).map((p) => `${p.id}|${p.shortLabel}|${(p.systemBody ? p.lookId : page.placeLookId(p.id)) || ''}`).join(',');
  /** What hangs in a zone, each with its way, its size and its distance, for the words about which stands before which. */
  function hungIn(zone) {
    const z = zoneNow(zone);
    return (z.hung ||= zonePlacesOf(zone).map((p) => ({ id: p.id, name: p.shortLabel, ...zoneStands(p) })));
  }
  /** The zone's sun as such a body, behind every one of them: half a degree across, or as wide as its system's star is from there. */
  function sunIn(zone) {
    const s = zoneSun(zone), o = zoneNow(zone).orbit;
    return { id: zoneSunKey(zone), name: 'The sun', dir: skyDirection(s.yaw, s.pitch), size: o?.motion.shade ? (o.work.sunRad[0] * 360) / Math.PI : 0.5, distance: Infinity };
  }
  const stretch = { x: 0, y: 1, z: 0, stand: 'within' };
  /** Where a body of a zone stands: its way, its size across and its distance. */
  function zoneStands(p) {
    if (p.zoneBody?.belt) {
      const z = zoneNow(p.zone);
      return { dir: turnWay(z.at.turn, beltStretch(z.M, z.st, p.zoneBody.i, stretch)), size: 24, distance: Infinity };
    }
    if (p.zoneBody) return p.zoneBody.row;
    const e = page.settingsOf(p);
    return { dir: skyDirection(e.yaw, e.pitch), size: e.size, distance: e.distance };
  }
  /** A picked belt of the zone's system written into `m` as the place view marks it: its name at its nearest stretch and a line along its plane; null for no belt that hangs. */
  function beltMark(p, m) {
    if (!p.zoneBody?.belt || !p.zoneBody.shown) return null;
    const z = zoneNow(p.zone);
    m.id = p.id;
    m.name = p.shortLabel;
    m.dir = zoneStands(p).dir;
    m.size = 24;
    m.belt = true;
    m.normal = turnWay(z.at.turn, beltNormal(z.M, z.st, p.zoneBody.i));
    m.drawnHere = false;
    m.under = '';
    return m;
  }
  /** The rows of a zone's list. */
  function zoneRowsOf(zone) {
    const z = zoneNow(zone);
    return zoneRowsFor({ zone, places: z.places.filter((p) => page.hangs(p) && (!z.gone.has(p.id) || z.left.has(p.id))), bodies: [...z.ids.values()], hide: z.record.hide, away: z.left, called: (p) => ({ name: zoneNameOf(p), kind: zoneKindOf(p) }) });
  }
  /**
   * Where the zone's own place of the world it hangs over stands: SWG's as SWG has it, whatever he moved it to in the zone's first
   * way, and that of a zone of his own as he has it. The buttons that put the planet as wide and where SWG has it read it. Null for none.
   */
  function worldPlaceIn(zone) {
    const z = zoneNow(zone), planet = z.over && planetOfWorld(z.over.world);
    const p = z.over && (z.places.find((q) => !q.invented && q.id === `${zone}:planet_${planet}`) || z.places.find((q) => (!q.invented || state.added.zones[zone]) && z.at.pairs.get(q.id) === z.over.body));
    return !p ? null : p.invented ? page.settingsOf(p) : p.swg;
  }
  /** A body put into its zone's sky or out of it: of its system by its own word here, one of SWG's brought back into true orbit or not, one of the owner's put away or brought back. */
  function showIn(zone, id, on) {
    const z = zoneNow(zone), b = z.ids.get(id);
    if (b) setOwn(state.zoneWays, zone, b.key, 'shown', on === b.ground ? null : on);
    else if (z.orbit && z.alone.includes(id)) setBrought(state.zoneWays, zone, id, on);
    else setHidden(state.zoneWays, zone, id, !on);
  }

  return { zoneNow, zoneSun, zoneBodyOf, pairPlace, pairedIn, tiedLookOf, hungAs, zonePlaceNow, zoneNameOf, zoneKindOf, zonePlacesOf, itemsKeyOf, hungIn, sunIn, zoneStands, beltMark, zoneRowsOf, worldPlaceIn, showIn };
}

/** The kind of body a look is of, for one of the owner's own. */
function kindOfLook(look) {
  if (look?.kind === 'model') return 'station';
  if (look?.generated?.volume) return 'gas';
  const recipe = look?.generated?.recipe;
  return !recipe ? 'body' : recipe === 'gasgiant' ? 'giant' : recipe === 'moon' ? 'moon' : 'planet';
}

// ---------------------------------------------------------------------------------------------
// a body added to a zone

/**
 * Which way round a body `size` degrees across is hung when it is added while the view looks at `yaw` and `pitch`: there, or as far
 * to the right as leaves it clear of `others` ({ yaw, pitch, size }), so two added one after the other do not hide one another.
 */
export function clearSpot(yaw, pitch, size, others) {
  const clear = (at) => others.every((o) => {
    const w = skyDirection(o.yaw, o.pitch);
    return Math.acos(Math.min(1, at.x * w.x + at.y * w.y + at.z * w.z)) > ((size + o.size) / 2) * (Math.PI / 180);
  });
  for (let d = 0; d < 360; d++) if (clear(skyDirection(yaw + d, pitch))) return yaw + d;
  return yaw;
}

/** An id for a body added to a zone, of its name: free among `taken`. */
export function addedId(zone, name, taken) {
  const plain = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 56).replace(/_+$/, '') || 'body';
  let id = `${zone}:${plain}`;
  for (let n = 2; taken(id); n++) id = `${zone}:${plain}#${n}`;
  return id;
}

/**
 * What can be added to a zone, in the order it is offered: its own system's bodies, the other systems', and every look. `systems`
 * is [id, name, system]; `own` the zone's own system (`id`), its bodies as they stand here (`zoneBodies`' list), which of them the
 * zone's own places stand for (`pairs`, the world below among them, which is none of its own sky's bodies) and whether they hang
 * in the zone (`hung`); `looks` the library's groups in its order, each [group, [[id, name]]]. A star is a zone's own and a
 * belt is its system's, so neither is offered.
 */
export function addable({ systems, own, looks }) {
  const groups = [];
  const title = (name) => (/system$/i.test(name) ? name : `${name} system`);
  const bodiesOf = (id, sys, here) => {
    const out = [];
    for (const b of sys.bodies) {
      if (b.kind === 'star' || b.kind === 'pair' || b.kind === 'belt') continue;
      const each = b.kind === 'group' ? (b.members || []).map((m, k) => [`${b.id}#${k + 1}`, m.name || b.name]) : [[b.id, b.name || b.id]];
      for (const [key, name] of each) {
        // (where the system hangs in the zone already, one of its bodies left out of it is only put back where the system has it)
        const back = own?.hung && here && !here.get(key);
        out.push({ value: back ? `hang:${key}` : `body:${id}:${key}`, name: back ? `${name} (where the system has it)` : name, here: !!here?.get(key) });
      }
    }
    return out;
  };
  const list = [...systems].sort((a, b) => (b[0] === own?.id) - (a[0] === own?.id) || a[1].localeCompare(b[1]));
  for (const [id, name, sys] of list) {
    const mine = id === own?.id;
    const here = mine ? new Map([...own.bodies.map((b) => [b.key, b.pair ? true : own.hung && b.shown]), ...[...own.pairs.values()].filter(Boolean).map((body) => [body, true])]) : null;
    const bodies = bodiesOf(id, sys, here);
    if (bodies.length) groups.push({ title: `${title(name)}${mine ? ', this zone\'s own' : ''}`, own: mine, bodies });
  }
  for (const [group, those] of looks) if (those.length) groups.push({ title: `Looks: ${group}`, own: false, bodies: those.map(([id, name]) => ({ value: `look:${id}`, name, here: false })) });
  return groups;
}
