// How the space body viewer changes what it keeps of a space zone (`zoneWays.js` says what a zone's record holds, and works out
// where everything then stands, here and in the game). Every function here touches one zone's record and nothing else: a zone's
// numbers follow its star system or are its own, and none of them is ever written back to a system or to a ground.
//
// Pure (no page), so the node test runs the page's own way through a zone (`tools/swg/tests/zoneWays.test.ts`).

import { OWN_START, cleanZoneWays, pairsOf } from '../src/sky/system/zoneWays.js';
import { effective, skyDirection } from '../src/sky/system/places.js';

/** One zone's record changed by `fn` and made safe; a zone left as SWG has it keeps none. */
export function changeZone(ways, zone, fn) {
  const record = JSON.parse(JSON.stringify(ways[zone] || {}));
  fn(record);
  const made = cleanZoneWays({ [zone]: record })[zone];
  if (made) ways[zone] = made;
  else delete ways[zone];
}

/** What of a system's body in a zone can follow the system or be its own: `hold` is the place it is held still at. */
export const TIES = ['across', 'up', 'hold', 'size', 'distance', 'tilt', 'turn', 'spin', 'brightness', 'look', 'light'];

/** A number (or the look, the light, the place it is held at) of a system's body made its own in a zone; null ties it again, and so does what it is where it is tied, for a number that starts from one (`OWN_START`). */
export function setOwn(ways, zone, key, field, value) {
  changeZone(ways, zone, (r) => {
    const own = ((r.system ||= { bodies: {} }).bodies[key] ||= {});
    const tied = value === null || value === undefined || (OWN_START[field] !== undefined && Math.abs(value - OWN_START[field]) < 1e-9);
    if (tied) delete own[field];
    else own[field] = value;
    // (held still, it is where it is held: how far it stood from the system's place says nothing more)
    if (field === 'hold' && !tied) { delete own.across; delete own.up; }
  });
}

/** How many of a body's numbers are the zone's own, and of all a zone's. */
export const untied = (own) => TIES.reduce((n, k) => n + (own[k] === undefined ? 0 : 1), 0);
export const ownCount = (record) => Object.values(record?.system?.bodies || {}).reduce((n, own) => n + untied(own), 0);
/** Every number of the zone's system tied to it again. Which bodies hang here stays as chosen: that is no number of theirs. */
export function tieAll(ways, zone) {
  changeZone(ways, zone, (r) => { for (const own of Object.values(r.system?.bodies || {})) for (const k of TIES) delete own[k]; });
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

/** A body of the owner's own put out of the zone's sky for now, or back in it. */
export function setHidden(ways, zone, place, on) {
  changeZone(ways, zone, (r) => { r.hide = [...(r.hide || []).filter((p) => p !== place), ...(on ? [place] : [])]; });
}
/** A body taken away for good leaves nothing of itself in its zone's record. */
export function forgetPlace(ways, zone, place) {
  changeZone(ways, zone, (r) => { r.hide = (r.hide || []).filter((p) => p !== place); if (r.pairs) delete r.pairs[place]; });
}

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
