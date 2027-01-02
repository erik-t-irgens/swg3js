// The travel tickets a character holds, kept by the server while a browser plays there.
//
// A ticket is bought with the character's credits, which the server holds (purse.mjs), so it is kept beside them: bought in the
// evening, it is still in hand the next day, on whichever PC the character is played from. What a ticket is good for is the
// browser's to say (`src/world/travelTerminal.ts`): this file keeps the list and knows nothing of worlds, ports or shuttles.
//
// A browser says what changed and never what the whole list is: the tickets it bought and the names of those it used or threw
// away. What it says twice changes nothing the second time, so a browser that heard no answer says it again; and two lists
// that grew apart (a few rides bought with nobody listening) are joined by it, where a whole list would wipe the other's out.
//
// Nothing in here touches a socket or a clock: every answer is `{ ok, tell }` as the purse's is, and writing to the disk is one
// callback handed in. Like the rest of this server it believes its players: a browser that says it bought a ticket has one.
//
// Dependency-free, and shared with tools/swg/tests/tickets.test.ts.

/** What a hail says when this server keeps tickets. A browser that hears less keeps them itself. */
export const TICKETS_VERSION = 1;

/** Every number this file invents. */
export const TICKET_TUNING = {
  /** How many a character holds, the oldest thrown away past it: the browser's own number (`TICKETS_HELD`). */
  held: 12,
  /** How many names of spent tickets one word may carry. */
  gone: 64,
  /** How many ticket words one browser may send in a second. */
  perSecond: 4,
};

const RESERVED = ['__proto__', 'constructor', 'prototype'];
const ID = /^[A-Za-z0-9-]{1,48}$/;
const TRIPS = ['local', 'skip', 'space'];

/** A short line of words with nothing in it that is not one, or null. */
function words(x, most) {
  return typeof x === 'string' && x.length > 0 && x.length <= most && !/[\u0000-\u001f\u007f]/.test(x) ? x : null;
}

/** A ticket off the wire or the disk with nothing in it but a ticket, or null. */
export function cleanTicket(x) {
  if (!x || typeof x !== 'object') return null;
  if (typeof x.id !== 'string' || !ID.test(x.id) || RESERVED.includes(x.id)) return null;
  const from = words(x.from, 64);
  const pack = words(x.pack, 64);
  const to = words(x.to, 96);
  if (!from || !pack || !to) return null;
  const num = (v, most) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most;
  const at = x.at && typeof x.at === 'object' && num(x.at.x, 1e7) && num(x.at.z, 1e7) ? { x: x.at.x, z: x.at.z } : null;
  const out = { id: x.id, from, pack, to, at, price: num(x.price, 1e9) && x.price > 0 ? Math.floor(x.price) : 0, bought: num(x.bought, 1e15) && x.bought > 0 ? Math.floor(x.bought) : 0 };
  if (TRIPS.includes(x.trip)) out.trip = x.trip;
  if (typeof x.skipSpace === 'boolean') out.skipSpace = x.skipSpace;
  return out;
}

/** A list of tickets cleaned: no two of one name, and no more than may be held, the newest kept. */
export function cleanTickets(x, tuning = TICKET_TUNING) {
  const out = [];
  if (!Array.isArray(x)) return out;
  for (const raw of x.slice(-4 * tuning.held)) {
    const t = cleanTicket(raw);
    if (t && !out.some((o) => o.id === t.id)) out.push(t);
  }
  return out.slice(-tuning.held);
}

/** Apply one change about tickets to the world in memory: the same as it happens and as the log is played back. */
export function applyTickets(data, rec) {
  if (!rec || typeof rec !== 'object' || rec.t !== 'tickets') return false;
  if (typeof rec.id !== 'string' || !rec.id || RESERVED.includes(rec.id)) return false;
  data.tickets ??= Object.create(null);
  const list = cleanTickets(rec.list);
  if (list.length) data.tickets[rec.id] = list;
  else delete data.tickets[rec.id];
  return true;
}

/** Whether this browser may send another ticket word this second. One dropped is said again. */
export function mayTickets(window, now, tuning = TICKET_TUNING) {
  if (now - window.at >= 1000) {
    window.at = now;
    window.lines = 0;
  }
  window.lines++;
  return window.lines <= tuning.perSecond;
}

export class Tickets {
  /** @param {{ tuning?: Record<string, number>, write?: (rec: object) => void }} options */
  constructor({ tuning = TICKET_TUNING, write = () => {} } = {}) {
    this.tuning = tuning;
    this.write = write;
    /** @type {Map<string, object[]>} character to its tickets, newest last */
    this.held = new Map();
  }

  /** Take the world the store read back. Called once, before anybody is connected. */
  load(data) {
    for (const id of Object.keys(data?.tickets ?? {})) {
      const list = cleanTickets(data.tickets[id], this.tuning);
      if (list.length) this.held.set(id, list);
    }
  }

  of(character) {
    return this.held.get(character) ?? [];
  }

  /**
   * What a browser says of a character's tickets: those bought, those gone, or neither, which only asks. Bought first and gone
   * after, since a ticket can be both by the time it is said. It is answered with the whole list and the word's own number.
   */
  hear(character, session, msg) {
    if (!character) return { ok: false, tell: [] };
    const was = this.of(character);
    let list = was;
    for (const raw of Array.isArray(msg.add) ? msg.add.slice(0, this.tuning.held) : []) {
      const t = cleanTicket(raw);
      if (t && !list.some((o) => o.id === t.id)) list = [...list, t];
    }
    const gone = Array.isArray(msg.gone) ? msg.gone.slice(0, this.tuning.gone) : [];
    if (gone.length) list = list.filter((t) => !gone.includes(t.id));
    if (list.length > this.tuning.held) list = list.slice(-this.tuning.held);
    if (list.length !== was.length || list.some((t, i) => t !== was[i])) {
      if (list.length) this.held.set(character, list);
      else this.held.delete(character);
      this.write({ t: 'tickets', id: character, list });
    }
    const n = typeof msg.n === 'number' && Number.isFinite(msg.n) ? msg.n : 0;
    return { ok: true, tell: [{ to: session, msg: { t: 'tickets', n, list } }] };
  }

  /** What the status page prints. */
  describe() {
    let total = 0;
    for (const l of this.held.values()) total += l.length;
    return { characters: this.held.size, tickets: total, tuning: this.tuning };
  }
}
