// The travel tickets kept over logging out (`src/net/tickets.ts`, `server/tickets.mjs`): alone in this browser, and with a
// server through a real relay and the browser's own socket, which is also started again on what it wrote down.
//
// What it guards: a ticket bought is there the next day, with everything it says (several of them, the one picked, a trip
// through space or not); one used or thrown away never comes back; and a line that drops in the middle loses neither.
//
// Run: node tools/swg/tests/tickets.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TICKET_TUNING, TICKETS_VERSION as SERVER_SAYS, Tickets, applyTickets, cleanTicket, cleanTickets, mayTickets } from '../../../server/tickets.mjs';
import { applyChange, emptyWorld } from '../../../server/store.mjs';
import { TICKETS_VERSION, TicketBook, readTicket } from '../../../src/net/tickets.ts';
import { TICKETS_HELD, pickTicket, ticketText, tripOf, type Ticket } from '../../../src/world/travelTerminal.ts';

let passed = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
}
const ticket = (id: string, over: Partial<Ticket> = {}): Ticket => ({ id, from: 'tatooine', pack: 'tatooine', to: 'Bestine Starport', at: { x: 12.5, z: -40 }, price: 100, bought: 1750000000000, trip: 'local', ...over });
const ids = (l: readonly { id: string }[]) => l.map((t) => t.id).join();

/** A browser's own store, and a book on it: a new book on the same store is the same browser another day. */
function book(shelf: Map<string, string>, over: { server?: () => string; send?: (m: Record<string, unknown>) => void; changed?: () => void } = {}) {
  let n = 0;
  return new TicketBook({ server: over.server ?? (() => ''), send: over.send ?? (() => {}), get: (k) => shelf.get(k) ?? null, set: (k, v) => void shelf.set(k, v), changed: over.changed ?? (() => {}) }, () => `x${++n}`);
}

// ---- alone ---------------------------------------------------------------------------------------------
{
  const shelf = new Map<string, string>();
  const a = book(shelf);
  a.use('han');
  ok(a.list.length === 0 && a.using === '', 'a character who never bought one holds none');
  const far = ticket('b', { pack: 'naboo', to: 'Theed Starport', at: null, price: 1000, trip: 'space', skipSpace: false });
  const skip = ticket('c', { pack: 'corellia', to: 'Coronet Starport', at: null, trip: 'skip', skipSpace: true });
  a.add(ticket('a'));
  a.add(far);
  a.add(skip);
  a.pick('b');
  const next = book(shelf);
  next.use('han');
  ok(JSON.stringify(next.list) === JSON.stringify([ticket('a'), far, skip]), 'logged out and in again, every ticket is there, with all it says');
  ok(next.using === 'b' && pickTicket(next.list, next.using, 'tatooine')!.id === 'b', 'and the one picked is still the one the collector would take');
  ok(tripOf(next.list[1]) === 'space' && tripOf(next.list[2]) === 'skip' && /space skipped/.test(ticketText(next.list[2], 'tatooine')), 'the trip through space and the one that skips it are what they were');
  next.drop('b');
  ok(ids(next.list) === 'a,c' && next.using === 'c', 'one handed in is gone, and the last bought is the next');
  const third = book(shelf);
  third.use('han');
  ok(ids(third.list) === 'a,c', 'and it does not come back the next day');
  third.use('leia');
  ok(third.list.length === 0, "another character's hands are their own");
  third.use('han');
  for (let i = 0; i < TICKETS_HELD + 3; i++) third.add(ticket(`n${i}`));
  ok(third.list.length === TICKETS_HELD && third.list[TICKETS_HELD - 1].id === `n${TICKETS_HELD + 2}`, `no more than ${TICKETS_HELD} are held, the oldest going first`);
  third.pick('nowhere');
  ok(third.using === `n${TICKETS_HELD + 2}`, 'a ticket not held cannot be picked');
  shelf.set('swg.tickets.han', '{"list": [1, {"id":"q"}, null');
  const broken = book(shelf);
  broken.use('han');
  ok(broken.list.length === 0, 'a store that cannot be read is empty hands, and no crash');
  broken.add(ticket('z'));
  const mended = book(shelf);
  mended.use('han');
  ok(ids(mended.list) === 'z', 'and the next ticket is kept as ever');
  ok(new TicketBook({ server: () => '', send() {}, get: () => null, set() {}, changed() {} }).newId() !== new TicketBook({ server: () => '', send() {}, get: () => null, set() {}, changed() {} }).newId(), 'no two browsers give two tickets one name');
}

// ---- what a ticket is, on both sides -------------------------------------------------------------------
{
  const good = ticket('a', { skipSpace: true });
  const odd: unknown[] = [null, 7, {}, { ...good, id: '' }, { ...good, id: '__proto__' }, { ...good, id: 'a b' }, { ...good, to: '' }, { ...good, to: 'x'.repeat(200) }, { ...good, from: 'a\nb' }, { ...good, pack: 5 }];
  ok(odd.every((o) => cleanTicket(o) === null), 'the server takes nothing that is not a ticket');
  ok(odd.filter((o) => (o as { id?: string } | null)?.id !== '__proto__').every((o) => readTicket(o) === null), 'nor does the browser');
  const loose = { ...good, at: { x: 'a', z: 1 }, price: -5, bought: Number.NaN, trip: 'sideways', extra: 'no' };
  ok(JSON.stringify(cleanTicket(loose)) === JSON.stringify(readTicket(loose)) && cleanTicket(loose).price === 0 && !('extra' in cleanTicket(loose)) && !('trip' in cleanTicket(loose)), 'and both read the same out of one that is half wrong');
  ok(JSON.stringify(cleanTicket(good)) === JSON.stringify(good) && JSON.stringify(readTicket(good)) === JSON.stringify(good), 'a good one comes through as it is');
  ok(SERVER_SAYS === TICKETS_VERSION && TICKET_TUNING.held === TICKETS_HELD, 'the two halves agree on their version and on how many are held');
  ok(cleanTickets([good, good, { ...good, id: 'b' }]).length === 2 && cleanTickets('no').length === 0, 'no ticket twice in a list');
}

// ---- the server's half ---------------------------------------------------------------------------------
{
  const log: Record<string, unknown>[] = [];
  const s = new Tickets({ write: (r: Record<string, unknown>) => void log.push(r) });
  const say = (msg: Record<string, unknown>, who = 'han') => (s.hear(who, 3, { t: 'tickets', ...msg }).tell[0]?.msg ?? { list: [] }) as { n: number; list: Ticket[] };
  ok(say({ n: 1 }).list.length === 0 && log.length === 0, 'asked by somebody with none, it answers none and writes nothing');
  ok(ids(say({ n: 2, add: [ticket('a'), ticket('b')] }).list) === 'a,b' && log.length === 1, 'two bought are held, and written down once');
  const twice = say({ n: 3, add: [ticket('a'), ticket('b')] });
  ok(ids(twice.list) === 'a,b' && twice.n === 3 && log.length === 1, 'the same said again changes nothing and is answered by its own number');
  ok(ids(say({ n: 4, add: [ticket('c')], gone: ['c', 'a'] }).list) === 'b', 'one bought and used before it was ever said is not left in hand');
  ok(say({ n: 5 }, 'leia').list.length === 0 && s.of('han').length === 1, "nobody hears of another's");
  ok(s.hear('', 3, { t: 'tickets', add: [ticket('a')] }).tell.length === 0, 'a line with no character holds nothing');
  for (let i = 0; i < 20; i++) say({ n: i, add: [ticket(`m${i}`)] });
  ok(s.of('han').length === TICKET_TUNING.held && s.of('han').at(-1)!.id === 'm19', 'the oldest go past the most that are held');
  const w = { at: 0, lines: 0 };
  ok(Array.from({ length: 8 }, () => mayTickets(w, 5)).filter(Boolean).length === TICKET_TUNING.perSecond, 'a browser may say only so much a second');
  // Played back from the log, and read from the snapshot, the world is the one that stood.
  const world = emptyWorld(1);
  for (const r of log) ok(applyChange(world, r), 'the store knows the record') ;
  ok(JSON.stringify(world.tickets.han) === JSON.stringify(s.of('han')), 'the log played back gives the same hands');
  const read = new Tickets();
  read.load(JSON.parse(JSON.stringify(world)));
  ok(ids(read.of('han')) === ids(s.of('han')), 'and so does the snapshot');
  applyTickets(world, { t: 'tickets', id: 'han', list: [] });
  ok(!('han' in world.tickets) && !applyTickets(world, { t: 'tickets', id: '__proto__', list: [] }), 'empty hands take no room, and no name is a way into the language');
}

// ---- a line that drops in the middle -------------------------------------------------------------------
{
  const s = new Tickets();
  const shelf = new Map<string, string>();
  let up = true;
  let deaf = false;
  let changes = 0;
  const b: TicketBook = book(shelf, {
    server: () => (up ? 'one' : ''),
    send: (m) => {
      const out = s.hear('han', 1, m);
      if (!deaf) b.word(JSON.parse(JSON.stringify(out.tell[0].msg)));
    },
    changed: () => void changes++,
  });
  b.use('han');
  b.claimed();
  b.add(ticket('a'));
  ok(ids(s.of('han')) === 'a' && b.report().owed === 0 && changes === 0, 'bought with a server, the server has it at once, and nothing the player did is told them again');
  deaf = true;
  b.add(ticket('b'));
  b.drop('a');
  ok(ids(s.of('han')) === 'b' && b.report().owed === 2, 'heard but not answered, it is still to be said');
  deaf = false;
  b.step(Date.now() + 4000);
  ok(ids(s.of('han')) === 'b' && b.report().owed === 0 && ids(b.list) === 'b', 'said again, it changes nothing, and is settled');
  up = false;
  b.add(ticket('c'));
  b.drop('b');
  ok(ids(s.of('han')) === 'b' && ids(b.list) === 'c', 'with the line down the browser goes on by itself');
  const later = book(shelf, { server: () => (up ? 'one' : ''), send: (m) => void later.word(JSON.parse(JSON.stringify(s.hear('han', 1, m).tell[0].msg))), changed: () => void changes++ });
  later.use('han');
  up = true;
  later.claimed();
  ok(ids(s.of('han')) === 'c' && ids(later.list) === 'c', 'closed and opened again, it tells the server what was bought and used meanwhile: nothing lost, and no spent ticket back');
  // The same character from another PC, which knows nothing of it.
  const other = book(new Map(), { server: () => 'one', send: (m) => void other.word(JSON.parse(JSON.stringify(s.hear('han', 2, m).tell[0].msg))), changed: () => void changes++ });
  other.use('han');
  const was = changes;
  other.claimed();
  ok(ids(other.list) === 'c' && other.using === 'c' && changes === was + 1, "on another PC the server's list comes in, and whoever shows it is told");
  other.drop('c');
  later.claimed();
  ok(later.list.length === 0, 'and one used there is gone here');
  // Two lists that grew apart are joined, and neither wipes the other out.
  s.hear('luke', 1, { t: 'tickets', n: 1, add: [ticket('s')] });
  const alone = new Map<string, string>();
  const l = book(alone);
  l.use('luke');
  l.add(ticket('t'));
  const joined = book(alone, { server: () => 'one', send: (m) => void joined.word(JSON.parse(JSON.stringify(s.hear('luke', 1, m).tell[0].msg))) });
  joined.use('luke');
  joined.claimed();
  ok(ids(joined.list) === 's,t', 'bought alone here and with the server there, both are in hand');
  // An answer on its way while another ticket is bought.
  const late: Record<string, unknown>[] = [];
  const q = book(new Map(), { server: () => 'one', send: (m) => void late.push(JSON.parse(JSON.stringify(s.hear('lando', 1, m).tell[0].msg))) });
  q.use('lando');
  q.claimed();
  late.length = 0;
  q.add(ticket('1'));
  q.add(ticket('2'));
  q.word(late[0]);
  ok(ids(q.list) === '1,2', 'an answer from before the last ticket does not take it away');
  q.word(late[1]);
  ok(ids(q.list) === '1,2' && q.report().owed === 0, 'and the next one settles it');
}

// ---- two servers ---------------------------------------------------------------------------------------
{
  const shelf = new Map<string, string>();
  const halves: Record<string, Tickets> = { one: new Tickets(), two: new Tickets() };
  const sent: string[] = [];
  let at = '';
  /** The same browser another day: with that server, or alone. */
  const day = (server: string): TicketBook => {
    at = server;
    const b: TicketBook = book(shelf, { server: () => at, send: (m) => (sent.push(`${at}:${(m.add as Ticket[]).map((t) => t.id).join('+')}-${(m.gone as string[]).join('+')}`), b.word(JSON.parse(JSON.stringify(halves[at].hear('han', 1, m).tell[0].msg)))) });
    b.use('han');
    if (server) b.claimed();
    return b;
  };
  day('').add(ticket('a'));
  ok(ids(day('one').list) === 'a' && ids(halves.one.of('han')) === 'a', 'a ticket bought alone goes up to the first server that keeps them');
  day('one').add(ticket('b'));
  const two = day('two');
  ok(two.list.length === 0 && two.report().elsewhere === 2 && halves.two.of('han').length === 0, "a second server does not hear of the first one's tickets, and they are not in hand there");
  two.add(ticket('c'));
  ok(ids(two.list) === 'c' && two.using === 'c', 'what is bought there is in hand there');
  const alone = day('');
  ok(ids(alone.list) === 'a,b,c', 'and playing alone again nothing is missing');
  alone.drop('a');
  sent.length = 0;
  ok(ids(day('two').list) === 'c' && ids(halves.one.of('han')) === 'a,b' && sent.join() === 'two:-', "one of the first server's used alone is not the second one's to be told");
  ok(ids(day('one').list) === 'b' && ids(halves.one.of('han')) === 'b' && !day('one').report().owed, 'but the first is told, and it does not come back');
  // Said to a server that died before it answered: that one's credits paid for it.
  const dying = day('one');
  const word = dying.word.bind(dying);
  dying.word = () => {};
  dying.add(ticket('d'));
  dying.word = word;
  ok(ids(day('two').list) === 'c' && ids(day('').list).split(',').sort().join() === 'b,c,d', "a ticket the first never answered for is not given to the second, and is not lost");
  ok(ids(day('one').list) === 'b,d' && day('one').report().owed === 0, 'and the first has it');
}

// ---- through a real relay ------------------------------------------------------------------------------
if (typeof WebSocket === 'undefined') {
  console.log('     the relay round trip was skipped: this node has no WebSocket of its own');
  console.log(`\n${passed} checks passed`);
} else {
  const dir = mkdtempSync(join(tmpdir(), 'swg-tickets-relay-'));
  const port = 18901;
  process.env.PORT = String(port);
  process.argv.push(`--data=${dir}`);
  await import('../../../server/relay.mjs');
  const g = globalThis as unknown as Record<string, unknown>;
  g.window = { setTimeout, clearTimeout, setInterval, clearInterval };
  const { Net } = await import('../../../src/net/net.ts');
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const until = async (what: () => boolean, ms = 5000) => {
    for (let t = 0; t < ms && !what(); t += 50) await wait(50);
    return what();
  };
  /** One browser of a player: its key and its tickets on one shelf, its socket the game's own. */
  function browser(shelf: Map<string, string>, character: string, at = port) {
    g.localStorage = { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => void shelf.set(k, String(v)), removeItem: (k: string) => void shelf.delete(k) };
    const net = new Net();
    void net.session.player;
    const b = new TicketBook({ server: () => (net.session.ticketsVersion >= TICKETS_VERSION ? net.session.worldMade : ''), send: (m) => net.sendWord(m), get: (k) => shelf.get(k) ?? null, set: (k, v) => void shelf.set(k, v), changed() {} });
    b.use(character);
    net.session.onClaimed(() => b.claimed());
    net.onWord = (msg) => void (msg?.t === 'tickets' && b.word(msg));
    net.session.noteCharacter({ id: character, name: character }, { species: 'human_male', class: 'jedi', planet: 'tatooine', zone: '' });
    net.connect(`ws://127.0.0.1:${at}`, { name: character, species: 'human_male', class: 'jedi', planet: 'tatooine' });
    return { net, book: b };
  }
  const opened: { net: { disconnect(): void } }[] = [];
  try {
    const shelf = new Map<string, string>();
    const a = browser(shelf, 'char-a');
    opened.push(a);
    ok(await until(() => a.net.session.ticketsVersion === 1), "a real relay's greeting says it keeps tickets, and it reaches the session through the socket's own switch");
    a.book.add(ticket('one'));
    a.book.add(ticket('two', { pack: 'naboo', to: 'Theed Starport', at: null, trip: 'space', skipSpace: false }));
    ok(await until(() => a.book.report().owed === 0), 'two tickets bought are answered');
    a.net.disconnect();
    await wait(200);
    // The same player's key on another PC, with no tickets of its own.
    const second = new Map([...shelf].filter(([k]) => !k.startsWith('swg.tickets')));
    const c = browser(second, 'char-a');
    opened.push(c);
    ok(await until(() => ids(c.book.list) === 'one,two'), 'logged out and in again from a browser that never saw them, both are in hand');
    ok(tripOf(c.book.list[1]) === 'space' && c.book.list[0].at?.x === 12.5, 'with everything they say');
    c.book.drop('one');
    ok(await until(() => c.book.report().owed === 0), 'one is used');
    const status = (await (await fetch(`http://127.0.0.1:${port}/`)).json()) as { tickets: { characters: number; tickets: number } };
    ok(status.tickets.characters === 1 && status.tickets.tickets === 1, `and the status page counts what is held (${JSON.stringify(status.tickets)})`);
    c.net.disconnect();
    await wait(200);
    // A relay started again on a copy of that folder, as a power cut leaves it.
    ok(readFileSync(join(dir, 'world.log'), 'utf8').includes('"tickets"') || readFileSync(join(dir, 'world.json'), 'utf8').includes('Theed Starport'), 'what it holds is written down');
    const copy = mkdtempSync(join(tmpdir(), 'swg-tickets-restart-'));
    for (const f of readdirSync(dir)) copyFileSync(join(dir, f), join(copy, f));
    const child = spawn(process.execPath, [fileURLToPath(new URL('../../../server/relay.mjs', import.meta.url)), `--data=${copy}`, `--port=${port + 1}`], { stdio: 'ignore' });
    try {
      let back: ReturnType<typeof browser> | null = null;
      for (let tries = 0; tries < 40 && !back; tries++) {
        await wait(150);
        const tried = browser(shelf, 'char-a', port + 1);
        if (await until(() => tried.net.session.ticketsVersion === 1 && tried.book.list.length === 1, 900)) back = tried;
        else tried.net.disconnect();
      }
      ok(!!back && ids(back.book.list) === 'two', "started again, the server hands back what is left, and the first browser's old copy of the spent one goes");
      back?.net.disconnect();
    } finally {
      child.kill();
      setTimeout(() => {
        try {
          rmSync(copy, { recursive: true, force: true });
        } catch {
          // Still held for a moment: a temp folder.
        }
      }, 300).unref();
    }
    console.log(`\n${passed} checks passed`);
  } finally {
    for (const o of opened) o.net.disconnect();
  }
  setTimeout(() => process.exit(0), 500);
}
