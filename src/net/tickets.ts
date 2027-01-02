// The travel tickets in hand, kept when you log out.
//
// They are this character's own, under `swg.tickets.<character>` in this browser: a store of their own, so a write that fails
// takes nothing else with it. A server whose hail says `tickets` holds them too (`server/tickets.mjs`), and then its list is the
// one that counts and this is a copy of it: what was bought, used or thrown away here is told it, and told again until it
// answers, so a line that drops in the middle neither loses a ticket nor gives a spent one back. Tickets bought with no server
// go up to the first one that keeps them, as the rest of what a character owns does.
//
// A ticket belongs to the server it was said to, whose credits paid for it: with another server it is laid by and not in hand,
// so that one's shorter list takes nothing away, and playing alone every ticket is in hand, wherever it was bought.
//
// Which ticket the collector takes, how many may be held and what a ticket says are `src/world/travelTerminal.ts`' rules.
//
// Pure: the store, the line and the clock are handed in. Rule for this file (node runs it with type stripping): every value
// import with its `.ts`.

import { TICKETS_HELD, addTicket, type Ticket } from '../world/travelTerminal.ts';

/** The server's hail that keeps tickets, from this number on. */
export const TICKETS_VERSION = 1;
/** Milliseconds before something the server has not answered is said again. */
const AGAIN = 3000;
/** The most names of spent tickets kept for a server that has not heard of them. */
const GONE_KEPT = 64;

export interface TicketDeps {
  /** The server that keeps this character's tickets now, by a name no other has; '' with none. */
  server(): string;
  send(msg: Record<string, unknown>): void;
  get(key: string): string | null;
  set(key: string, value: string): void;
  /** The list moved without the player's doing: the server's came in. */
  changed(): void;
}

/** What a server has not answered yet: a ticket bought, or one gone; the word it was first said in, 0 for not yet said; and which server's it is, '' for the first that asks. */
interface Owed {
  id: string;
  gone: boolean;
  n: number;
  at: string;
}

const KEY = (character: string): string => `swg.tickets.${character}`;

/** A ticket out of the browser's store or off the wire, or null for anything that is not one. */
export function readTicket(raw: unknown): Ticket | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const words = (v: unknown, most: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= most && !/[\u0000-\u001f\u007f]/.test(v);
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!words(r.id, 48) || !/^[A-Za-z0-9-]+$/.test(r.id) || !words(r.from, 64) || !words(r.pack, 64) || !words(r.to, 96)) return null;
  const at = r.at as { x?: unknown; z?: unknown } | null | undefined;
  const t: Ticket = { id: r.id, from: r.from, pack: r.pack, to: r.to, at: at && num(at.x) && num(at.z) ? { x: at.x, z: at.z } : null, price: num(r.price) && r.price > 0 ? Math.floor(r.price) : 0, bought: num(r.bought) && r.bought > 0 ? Math.floor(r.bought) : 0 };
  if (r.trip === 'local' || r.trip === 'skip' || r.trip === 'space') t.trip = r.trip;
  if (typeof r.skipSpace === 'boolean') t.skipSpace = r.skipSpace;
  return t;
}

function readList(raw: unknown, most = TICKETS_HELD): Ticket[] {
  let out: Ticket[] = [];
  if (Array.isArray(raw)) for (const r of raw) {
    const t = readTicket(r);
    if (t) out = addTicket(out, t, most);
  }
  return out;
}

const sameList = (a: readonly Ticket[], b: readonly Ticket[]): boolean => a.length === b.length && a.every((t, i) => t.id === b[i].id);

export class TicketBook {
  /** The tickets in hand, newest last, and the one picked to be handed in. */
  list: readonly Ticket[] = [];
  using = '';
  private character = '';
  /** Those in hand and, before them, those laid by for other servers; and which server each belongs to, where one has been told of it. */
  private all: readonly Ticket[] = [];
  private readonly homes = new Map<string, string>();
  /** The server played with, from its claim on; '' alone. A line that drops for a moment does not change it. */
  private at = '';
  private owed: Owed[] = [];
  private said = 0;
  private saidAt = -Infinity;
  private readonly deps: TicketDeps;
  /** Names no other browser makes, for a ticket bought here. */
  private readonly name: () => string;

  constructor(deps: TicketDeps, name: () => string = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)) {
    this.deps = deps;
    this.name = name;
  }

  /** The character in play, whose tickets are read; '' for none, whose hands are empty. */
  use(character: string): void {
    this.character = character;
    this.at = '';
    this.list = this.all = [];
    this.using = '';
    this.homes.clear();
    this.owed = [];
    if (!character) return;
    try {
      const kept = JSON.parse(this.deps.get(KEY(character)) ?? 'null') as Record<string, unknown> | null;
      if (!kept || typeof kept !== 'object') return;
      this.list = this.all = readList(kept.list, Infinity);
      if (typeof kept.using === 'string' && this.list.some((t) => t.id === kept.using)) this.using = kept.using;
      const homes = (kept.homes ?? {}) as Record<string, unknown>;
      for (const t of this.all) if (typeof homes[t.id] === 'string') this.homes.set(t.id, homes[t.id] as string);
      for (const o of Array.isArray(kept.owed) ? kept.owed : []) if (o && typeof o.id === 'string') this.owed.push({ id: o.id, gone: o.gone === true, n: 0, at: typeof o.at === 'string' ? o.at : '' });
    } catch {
      // What is there cannot be read: the hands are empty, and the next ticket bought writes it afresh.
    }
  }

  newId(): string {
    return this.name();
  }

  /** A ticket bought, or back in hand: the one that will be handed in next. */
  add(ticket: Ticket): void {
    this.hold(addTicket(this.list, ticket));
    this.using = ticket.id;
    this.owed = this.owed.filter((o) => o.id !== ticket.id);
    this.owed.push({ id: ticket.id, gone: false, n: 0, at: '' });
    this.kept();
  }

  /** A ticket handed in or thrown away. The next one to be used is then the last bought. */
  drop(id: string): void {
    if (!this.list.some((t) => t.id === id)) return;
    const home = this.homes.get(id);
    this.hold(this.list.filter((t) => t.id !== id));
    this.owed = this.owed.filter((o) => o.id !== id);
    // One no server was ever told of is nobody's to be told about.
    if (home) this.owed.push({ id, gone: true, n: 0, at: home });
    this.kept();
  }

  /** The one to hand in, picked at the terminal. */
  pick(id: string): void {
    if (!this.list.some((t) => t.id === id)) return;
    this.using = id;
    this.write();
  }

  /** A server has this character: its own tickets are in hand, what it has not heard is said, and its list asked for. */
  claimed(): void {
    this.at = this.deps.server();
    for (const o of this.owed) o.n = 0;
    const was = this.list;
    this.list = this.at ? this.all.filter((t) => (this.homes.get(t.id) ?? this.at) === this.at) : this.all;
    this.choose();
    if (!sameList(was, this.list)) this.deps.changed();
    if (this.at) this.say();
  }

  /** A few times a second: what was said and never answered is said again. */
  step(now = Date.now()): void {
    if (now - this.saidAt >= AGAIN && this.owed.some((o) => o.at === '' || o.at === this.at) && this.shared) this.say(now);
  }

  /** The server's answer: its list, with whatever it has not heard of yet laid over it. */
  word(msg: Record<string, unknown>): void {
    if (msg.t !== 'tickets' || !Array.isArray(msg.list) || !this.character || !this.at) return;
    const n = typeof msg.n === 'number' ? msg.n : 0;
    this.owed = this.owed.filter((o) => o.at !== this.at || o.n === 0 || o.n > n);
    let list = readList(msg.list);
    for (const t of list) this.homes.set(t.id, this.at);
    for (const o of this.owed) {
      if (o.at !== '' && o.at !== this.at) continue;
      if (o.gone) list = list.filter((t) => t.id !== o.id);
      else {
        const mine = this.list.find((t) => t.id === o.id);
        if (mine) list = addTicket(list, mine);
      }
    }
    const was = this.list;
    this.hold(list);
    this.write();
    if (!sameList(was, list)) this.deps.changed();
  }

  /** What `__debug.terminal()` prints of it. */
  report(): { held: number; most: number; elsewhere: number; owed: number; shared: boolean } {
    return { held: this.list.length, most: TICKETS_HELD, elsewhere: this.all.length - this.list.length, owed: this.owed.length, shared: this.shared };
  }

  private get shared(): boolean {
    return this.at !== '' && this.deps.server() === this.at;
  }

  /** Another list in hand; what is laid by stays as it is. */
  private hold(list: readonly Ticket[]): void {
    const was = this.list;
    this.all = [...this.all.filter((t) => !was.includes(t)), ...list];
    this.list = list;
    for (const id of this.homes.keys()) if (!this.all.some((t) => t.id === id)) this.homes.delete(id);
    this.choose();
  }

  private choose(): void {
    if (!this.list.some((t) => t.id === this.using)) this.using = this.list[this.list.length - 1]?.id ?? '';
  }

  private kept(): void {
    // A ticket a server never heard of and never will is not told it; one that goes past the most held is forgotten.
    this.owed = this.owed.filter((o) => o.gone || this.all.some((t) => t.id === o.id)).slice(-(GONE_KEPT + TICKETS_HELD));
    if (this.shared) this.say();
    else this.write();
  }

  private say(now = Date.now()): void {
    this.said++;
    this.saidAt = now;
    const mine = this.owed.filter((o) => o.at === '' || o.at === this.at);
    for (const o of mine) {
      o.at = this.at;
      if (o.n === 0) o.n = this.said;
      if (!o.gone) this.homes.set(o.id, this.at);
    }
    // Written down before it is said, so that a page closed in the middle still knows whose each ticket is.
    this.write();
    const add = mine.filter((o) => !o.gone).map((o) => this.list.find((t) => t.id === o.id)).filter((t): t is Ticket => !!t);
    this.deps.send({ t: 'tickets', n: this.said, add, gone: mine.filter((o) => o.gone).map((o) => o.id).slice(-GONE_KEPT) });
  }

  private write(): void {
    if (!this.character) return;
    this.deps.set(KEY(this.character), JSON.stringify({ v: 1, list: this.all, using: this.using, homes: Object.fromEntries(this.homes), owed: this.owed.map((o) => ({ id: o.id, gone: o.gone, at: o.at })) }));
  }
}
