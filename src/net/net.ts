// The client of the relay (server/relay.mjs): a WebSocket that carries where this player is a
// few times a second and brings back everyone else's, with a reconnect when the line drops.

import type { Look } from '../player/look';
import type { WireFit } from '../vehicles/shipFit.ts';
import { sharedClock } from '../world/sharedClock.ts';
import { takeServerDays } from '../sky/system/worldDays.ts';
import { SESSION, Session, type CharacterSummary, type Settlement } from './session.ts';
import { rideFields, type PeerAboard } from './aboardMath.ts';
import { storyHailVersion } from '../story/storyWire.ts';
import { cleanStates } from '../world/worldState.ts';

export interface Hello {
  name: string;
  species: string;
  class: 'jedi' | 'bounty_hunter';
  planet: string;
  zone?: string;
  /** How the character looks: shape, height, colours and outfit, so the others draw it as it is. */
  look?: Look;
  /** The weapons in hand, by weapon id: right and left. */
  held?: { r?: string; l?: string };
  /**
   * The ship this player flies (or last flew), with its components, droid and paint (server/shipWire.mjs checks
   * it); its colours carried whole ride beside the paint (`colours`), which `fitFromWire` lays back over it.
   */
  ship?: { id: string; fit: WireFit };
  /** The colour their lightsaber's blade is lit in, as hex; left out by a browser built before this. */
  saber?: number;
  /**
   * The mood they are in, by name (`src/player/moods.ts`): one short word, resent when it changes
   * exactly as the look is. The others stand and walk in it where their pack has a branch for it,
   * and what they say is marked with it either way. Left out by a browser built before this, and by
   * anybody in no mood, so a peer without one is simply a peer with none.
   */
  mood?: string;
  /**
   * How they walk (`GAITS` in src/anim/locoTable.ts): the walk class's clips in their gait. Left out for the standard, by
   * a browser built before, and by a relay that does not pass it (one started before the animations' second wave), all
   * of which every build reads as the standard walk.
   */
  gait?: string;
}

/** The vehicle a peer is on: which (a garage id), where it is and how it is turned, and how the peer is in it. */
export interface PeerVehicle {
  id: string;
  p: [number, number, number];
  q: [number, number, number, number];
  /** Riding it from its seat, flying it from its rooms, or aboard as a passenger. */
  role: 'ride' | 'pilot' | 'aboard';
  /** The riding pose's name, for the rider's clip. */
  pose?: string;
  /** A ship with wings that open: 1 while the pilot's are open or opening, 0 while closed or closing. */
  w?: 0 | 1;
  /** 1 while the ship is set down on the ground: the picture of it stands still rather than gliding to each message. */
  landed?: 0 | 1;
  /**
   * This ship clamped onto another player's: whose (`to`, their relay id) and where it rests in that
   * ship's own frame. The picture of it is drawn from the carrier's pose times this, so it stays put on
   * the hull between messages instead of gliding about on it.
   */
  dock?: { to: number; p: [number, number, number]; q: [number, number, number, number] };
  /**
   * How it is moving as its own game has it, and when its place was true (server/vehicleWire.mjs, a relay whose hail
   * says `veh: 2`): its body's or its race drive's velocity (m/s), its turn about straight up (rad/s) and the moment on
   * the shared clock (ms). A watcher draws it where that carries it to (src/net/peerReckon.ts); a relay before it drops
   * all three, and the picture glides as it always did.
   */
  vl?: [number, number, number];
  yr?: number;
  at?: number;
}

/**
 * A player who is in a hull somebody else flies, and the rule that it takes the place of the
 * vehicle they ride. Both live in `./aboardMath.ts`, which nothing of three.js or the page reaches
 * into, so the node test can run the rule and the maths that go with it; the shape is passed on
 * from here because a peer's state is what carries it.
 */
export type { PeerAboard } from './aboardMath.ts';

/** The words two browsers pass about one ship clamped onto another (server/vehicleWire.mjs). */
export type AskWord = 'dock' | 'allow' | 'refuse' | 'undock';

export interface PeerState {
  p: [number, number, number];
  h: number;
  /** The rig state name (idle, run, ...). */
  s: string;
  /** Speed, m/s, for the clip's pace. */
  v: number;
  /** Mounted on a vehicle. */
  m: boolean;
  /** The saber is lit. */
  sab: boolean;
  /**
   * Their blade out of their hand: where it is in the world and how far it has spun, sent only
   * while it is in the air. A blade is a thing in flight with a place of its own, and nothing else
   * on the wire says where it is; on the other side it is drawn from a copy of their own hilt.
   */
  tb?: [number, number, number, number];
  /** The figure's whole turn (aboard a banked hull, adrift in space), when a heading is not enough. */
  q?: [number, number, number, number];
  /**
   * Where their head is looking, up or down: one byte, the middle of it level and a step of
   * `PITCH_WIRE` (`src/player/lookAt.ts`, which packs and unpacks it, and which no knob moves: both
   * ends decode with their own copy, so a step one browser could widen is not an agreement at all).
   * Left and right is the
   * heading this state already carries, so this is the whole of the head on the wire -- a head that
   * turns left and right but never looks up is the thing you would notice. A browser built before
   * this sends none and its peers' heads are simply level, as they always were.
   */
  pt?: number;
  /** The vehicle the peer is on, when they are on one. Never sent with `in`: one or the other. */
  veh?: PeerVehicle;
  /** The hull of another player's ship the peer is in, when they are in one: it replaces `veh`. */
  in?: PeerAboard;
  /** In a hyperspace jump, from its start until its tunnel opens at the far end: the peer and their ship are not shown. */
  j?: 1;
  /**
   * Their grappling hook (server/grappleWire.mjs), absent while there is no rope: `[0, x, y, z, vx, vy, vz]` the dart
   * flying (or a loose prop on the line, sent as the dart coming home), `[1, slack, ax, ay, az, w1x, ...]` a rope held,
   * every point a world point as their own screen drew it. Read rather than trusted (src/net/peerRope.ts).
   */
  gr?: number[];
  /**
   * Beside a held rope, the points of it that ride a third player's vehicle, six numbers each: `[kind, id, index, lx,
   * ly, lz, ...]`, kind 1 that player's vehicle by relay id, `index` the point's place in `gr`, and its place in that
   * vehicle's own frame, which every watcher puts on its own picture of the vehicle.
   */
  grf?: number[];
}

export interface Peer {
  id: number;
  hello: Hello;
  state: PeerState | null;
}

type Status = 'off' | 'connecting' | 'online' | 'reconnecting';

/**
 * What a server that holds the world may say, read off the same parsed message. It is its own shape
 * because two of its fields spell words the older messages already use: `s` is a rig state on a state
 * and a clock on a pong, and `word` is a docking word on an ask and a flag on a hail. Nothing is ever
 * read as both, because each case reads one shape or the other and never mixes them.
 */
interface ServerWord {
  v?: number;
  now?: number;
  epoch?: number;
  dayMs?: number;
  /** Where the server anchored its day when an admin last changed its length (see `server/clock.mjs`). */
  dayAt?: number;
  dayFrom?: number;
  /** Pass 2, wave 5: the worlds that keep their own day under an applied star system, `{ world: [lengthMs, phase] }` (`server/clock.mjs`). */
  days?: unknown;
  /** A refusal (`day`'s, for one): what the word is about. */
  do?: string;
  nonce?: string;
  word?: number;
  ff?: number;
  you?: { player?: string; character?: string; name?: string };
  keep?: string;
  character?: string;
  browser?: CharacterSummary;
  server?: CharacterSummary;
  take?: string;
  record?: CharacterSummary | null;
  why?: string;
  by?: string;
  c?: number;
  s?: number;
  /** The story a server's hail says it holds (`{ v, sets, tests }`); a relay before it says nothing. */
  story?: unknown;
  /** How a server's hail says it keeps what characters own (2: a row per thing); a server before it says nothing. */
  items?: number;
  /** How a server's hail says it passes a ship's paint on (2: a colour carried whole); a server before it says nothing. */
  paint?: number;
  /** Whether a server's hail says it keeps a player's props (1); a server before it says nothing. */
  props?: number;
  /** Whether a server's hail says it moves a house where it stands (2); a server before it says nothing. */
  homes?: number;
  /** Whether a server's hail says it holds each character's progress (1); a server before it says nothing. */
  progress?: number;
  /** Whether a server's hail says its ledger keeps carried gear, the grapple's rig (1); a server before it says nothing. */
  gear?: number;
  /** How a server's hail says it passes a vehicle on (2: with its motion); a server before it says nothing. */
  veh?: number;
  /** Whether a server's hail says it keeps a character's travel tickets (1); a server before it says nothing. */
  tickets?: number;
  /** Whether a server's hail says it carries the group's race word (1); a server before it says nothing. */
  race?: number;
  /**
   * The world states a server keeps (`{ restuss: 'living' }`), on its hail and on the `worldStates` word its admin's
   * change sends; a server before them says nothing, and each browser keeps its own setting (src/world/worldState.ts).
   */
  states?: unknown;
  /** Who has the developer's tools, on its hail (server/tools.mjs): `everyone` or `admin`; a server before it says nothing. */
  tools?: unknown;
}

/**
 * How often the socket asks the clock whether it wants a round trip, in milliseconds. It is not the
 * rate of the round trips themselves -- that is the shared clock's own `CLOCK_TUNE.pingSeconds`, and
 * `duePing()` is what decides -- because that number is live through `__sharedDay({ pingSeconds })` and
 * a timer set from it once at module load could only ever be made slower, never faster, which is the
 * direction anyone tuning a clock uses. A comparison a second costs nothing and allocates nothing.
 *
 * Invented: one second, small enough that the finest rate worth asking for is met.
 */
const PING_TICK = 1000;

/**
 * The first wire whose relay reads the version a hello says, and so the first a hello said in a newer one
 * than the server's has to be said again for (`Session.helloVersion`).
 */
const HELLO_VERSION_READ = 3;

const STORAGE = 'swg.server';
/** Set in the tab once the player has picked a server by hand in it, or none. */
const PICKED = 'swg.serverPicked';

/**
 * A look at a server's hail on a line of its own, closed the moment the hail is read: what an arrival on a world
 * with states asks of a saved server before the game's own line is made (a session's first world, whose line is
 * connected only after its loading screen), so the world stands the server's state on that very arrival. It says
 * nothing and claims nothing; a server that hears a line open and close again with no word between keeps nothing
 * of it. The hail as it came, or null: the relay that came before (which never hails), a far end that is not
 * there, or nothing within `waitMs`.
 */
export function peekHail(url: string, waitMs: number): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    let ws: WebSocket | null = null;
    let done = false;
    const finish = (v: Record<string, unknown> | null): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        /* closing is all that is left to do */
      }
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), Math.max(0, waitMs));
    try {
      ws = new WebSocket(url.trim());
    } catch {
      finish(null);
      return;
    }
    ws.onmessage = (e) => {
      let msg: unknown = null;
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        msg = null;
      }
      finish(msg && typeof msg === 'object' && (msg as { t?: unknown }).t === 'hail' ? (msg as Record<string, unknown>) : null);
    };
    ws.onerror = () => {
      /* onclose follows */
    };
    ws.onclose = () => finish(null);
  });
}

export class Net {
  private socket: WebSocket | null = null;
  private url = '';
  private hello: Hello | null = null;
  private retryTimer = 0;
  private retryDelay = 1000;
  /** Whether a line is wanted: set by asking to connect, cleared by putting it down or being turned away (`wanted`). */
  private wantedLine = false;
  /**
   * Who this browser is, and what the server on the other end holds. It is here rather than beside the
   * game because it is the socket that hears the words it answers; everything else in the game asks the
   * session, never the socket, what is true.
   */
  readonly session = new Session();
  /** The wait for the server to speak first, and the clock's round trips. */
  private hailTimer = 0;
  private pingTimer = 0;
  /** Whether the hello has gone on this line yet: it waits for the handshake to be settled one way or the other. */
  private greeted = false;
  /**
   * The hello went on the wait running out rather than on the handshake, so the far end may have
   * thrown it away: a server started with a join word listens to nothing until a browser has claimed.
   * If the hail then turns up late, the hello has to be said again, or this browser sits on the server
   * with no record at all -- every state it sends dropped, invisible to everyone including itself, and
   * nothing in the game to say why.
   */
  private greetedEarly = false;
  /** The version the last hello on this line said; nought before one has gone. */
  private helloSaid = 0;
  status: Status = 'off';
  id = 0;
  readonly peers = new Map<number, Peer>();
  onJoin: (peer: Peer) => void = () => {};
  onLeave: (id: number) => void = () => {};
  onHello: (peer: Peer) => void = () => {};
  onState: (id: number, state: PeerState) => void = () => {};
  onEmote: (id: number, clip: string) => void = () => {};
  /** A word meant for this player alone: one ship asking another's pilot for room on their hull, and the answer. */
  onAsk: (from: number, word: AskWord) => void = () => {};
  onStatus: (status: Status, detail: string) => void = () => {};
  /** Something the player has to read: joining, being taken over, a refusal. The message line takes it. */
  onNotice: (text: string) => void = () => {};
  /**
   * A word from a server that holds the world which this socket does not read itself: a group's
   * roster and its news, and a line of chat. It is handed over as it arrived, whole, because what it
   * means belongs to the module that asked for it (src/net/groups.ts) and not here. An old relay
   * never sends any of these, so with one this is never called.
   */
  onWord: (msg: Record<string, unknown>) => void = () => {};
  /**
   * The world states a server keeps, as this line heard them (src/world/worldState.ts, cleaned): on its hail (null
   * for a server whose hail carries none, and for the relay that came before, which never hails), on its admin's
   * `worldStates` word, and null again when the line is put down on purpose or this browser is turned away or taken
   * over. A line that merely drops says nothing, and the last word stands while it comes back.
   */
  onStates: (states: Record<string, string> | null, why: 'hail' | 'word' | 'gone') => void = () => {};

  /**
   * The server to play on: the one in ?server=, which is none where that is empty (the launcher's "On your own"), else the one
   * kept in this browser. Until the player picks one in this tab (`saveUrl`): a pick is newer than the link, and stands over a
   * reload of the page too.
   */
  static savedUrl(): string {
    const asked = Net.picked() ? null : new URLSearchParams(location.search).get('server');
    return asked === null ? Net.keptUrl() : asked.trim();
  }

  /** The server kept in this browser, whatever the address asks for: what the Multiplayer page offers. */
  static keptUrl(): string {
    try {
      return localStorage.getItem(STORAGE) ?? '';
    } catch {
      return '';
    }
  }

  /** The player's own pick on the Multiplayer page; '' for none. */
  static saveUrl(url: string): void {
    try {
      if (url) localStorage.setItem(STORAGE, url);
      else localStorage.removeItem(STORAGE);
      sessionStorage.setItem(PICKED, '1');
    } catch {
      /* no storage */
    }
  }

  private static picked(): boolean {
    try {
      return sessionStorage.getItem(PICKED) !== null;
    } catch {
      return false;
    }
  }

  constructor() {
    // The session answers the server through this socket, and what it needs the player to read goes
    // where every other notice goes. Both are read at call time, so the game may replace `onNotice`.
    this.session.send = (msg) => this.send(msg);
    this.session.onNote = (text) => this.onNotice(text);
  }

  get online(): boolean {
    return this.status === 'online';
  }

  /**
   * Whether a line is wanted: true from asking to connect until the line is put down on purpose or the
   * far end turns this browser away or hands its character to another, and true through a line that has
   * merely dropped and is being made again. What keeps a player's things the server's through a blip
   * (`src/net/propsKept.ts`'s `keeperOf`), where `session.authority` alone would read a blip as no server.
   */
  get wanted(): boolean {
    return this.wantedLine;
  }

  /** Connect (or reconnect) to a relay and announce who this is; the hello is repeated on every reconnect. */
  connect(url: string, hello: Hello): void {
    this.url = url.trim();
    this.hello = hello;
    // `wanted` is what the reconnect hangs on, and being taken over or turned away clears it; asking to
    // connect is the one thing that sets it again, because this time the player asked for it.
    this.wantedLine = !!this.url;
    this.open();
  }

  /** Who and where this player is now (a new world after travel); sent at once when online. */
  setHello(hello: Hello): void {
    this.hello = hello;
    // Before the handshake has settled the hello has not gone yet, and the one the handshake sends will
    // be this one: a server started with a join word listens to nothing until it knows who is there, so
    // a hello sent ahead of the claim would simply be dropped and never sent again.
    if (this.online && this.greeted) this.sayHello(hello);
  }

  /** The hello, once per line, after the handshake has settled one way or the other. */
  private greet(): void {
    if (this.greeted || this.socket?.readyState !== WebSocket.OPEN) return;
    this.greeted = true;
    if (this.hello) this.sayHello(this.hello);
  }

  /** A hello said, in the version the session says to say it in (`Session.helloVersion`), and that version kept. */
  private sayHello(hello: Hello): void {
    const v = this.session.helloVersion();
    this.helloSaid = v;
    this.send({ t: 'hello', v, ...hello });
  }

  disconnect(): void {
    this.wantedLine = false;
    window.clearTimeout(this.retryTimer);
    this.stopTimers();
    this.socket?.close();
    this.socket = null;
    this.clearPeers();
    this.session.closed();
    // Put down on purpose: the day goes back to this browser's own clock rather than carrying the
    // server's offset about with it, and its world states to this browser's own settings.
    sharedClock.none();
    this.onStates(null, 'gone');
    this.setStatus('off', '');
  }

  /** One round trip for the clock, when it wants one: the answer comes back to the case above. */
  private ping(): void {
    if (sharedClock.duePing()) this.send({ t: 'ping', c: sharedClock.beginPing() });
  }

  /** The wait for a hail and the clock's round trips, both stopped whenever the socket goes. */
  private stopTimers(): void {
    window.clearTimeout(this.hailTimer);
    window.clearInterval(this.pingTimer);
    this.hailTimer = 0;
    this.pingTimer = 0;
  }

  private open(): void {
    if (!this.wantedLine || !this.url) return;
    window.clearTimeout(this.retryTimer);
    this.stopTimers();
    this.socket?.close();
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch (err) {
      this.setStatus('off', `bad address: ${err instanceof Error ? err.message : String(err)}`);
      this.wantedLine = false;
      return;
    }
    this.socket = ws;
    this.setStatus(this.retryDelay > 1000 ? 'reconnecting' : 'connecting', this.url);
    ws.onopen = () => {
      this.retryDelay = 1000;
      this.greeted = false;
      this.greetedEarly = false;
      this.helloSaid = 0;
      this.setStatus('online', this.url);
      this.session.opening();
      // With no join word the hello goes at once, exactly as it always did, and the claim follows the
      // server's challenge whenever that arrives. With a word it waits for the challenge, because a
      // server started with one listens to nothing until it has been told who is there: a hello sent
      // ahead of the claim would be dropped and never sent again. The wait below is the backstop for a
      // line that says nothing at all, which is the relay that came before.
      if (!this.session.word) this.greet();
      this.hailTimer = window.setTimeout(() => {
        this.hailTimer = 0;
        this.session.hailTimedOut();
        sharedClock.none();
        // The relay that came before keeps no world state: every browser keeps its own setting.
        this.onStates(null, 'hail');
        // With a word set nothing has been said yet, so this hello is the one going ahead of a claim.
        // With none, the hello went at the moment the line opened and was kept by whatever is there.
        this.greetedEarly = !!this.session.word;
        this.greet();
      }, SESSION.hailWait);
    };
    ws.onmessage = (e) => this.receive(String(e.data));
    ws.onclose = () => {
      if (this.socket !== ws) return;
      this.socket = null;
      this.stopTimers();
      this.clearPeers();
      this.session.closed();
      // The line dropped rather than being put down: what the clock had estimated is kept and the day
      // carries on at its own rate, so nothing jumps while the line comes back.
      sharedClock.lost();
      if (!this.wantedLine) return;
      this.setStatus('reconnecting', `in ${Math.round(this.retryDelay / 1000)} s`);
      this.retryTimer = window.setTimeout(() => this.open(), this.retryDelay);
      this.retryDelay = Math.min(15000, this.retryDelay * 2);
    };
    ws.onerror = () => {
      /* onclose follows */
    };
  }

  private clearPeers(): void {
    for (const id of [...this.peers.keys()]) {
      this.peers.delete(id);
      this.onLeave(id);
    }
  }

  private setStatus(status: Status, detail: string): void {
    this.status = status;
    this.onStatus(status, detail);
  }

  private send(msg: Record<string, unknown>): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(msg));
  }

  /** Where this player is now; a few times a second is plenty. */
  sendState(state: PeerState): void {
    if (this.online) this.send({ t: 'state', ...state });
  }

  sendEmote(clip: string): void {
    if (this.online) this.send({ t: 'emote', clip });
  }

  /** A word to one other player: the relay passes it to them and to nobody else. */
  sendAsk(to: number, word: AskWord): void {
    if (this.online && to > 0) this.send({ t: 'ask', to, word });
  }

  /**
   * A word for a server that holds the world, made up by whoever owns that kind of word (a group
   * being asked for, a line of chat). It goes out as it is given, once the handshake has settled: a
   * server started with a join word listens to nothing before that, and an old relay drops anything
   * it does not know, so nothing has to ask which kind of far end it is talking to.
   */
  sendWord(msg: Record<string, unknown>): void {
    if (this.online && this.greeted) this.send(msg);
  }

  /**
   * Ask the server to stand a world in another state (`worldStateSet`): the admin's alone, and only a value the key
   * allows. The answer is the `worldStates` word to everybody connected, or a refusal to this browser.
   */
  setWorldState(key: string, value: string): boolean {
    if (!this.online || !this.greeted) return false;
    this.send({ t: 'worldStateSet', key, value });
    return true;
  }

  private receive(text: string): void {
    let msg: { t: string; id?: number; hello?: Hello; peers?: Peer[]; clip?: string; word?: string } & Partial<PeerState>;
    try {
      msg = JSON.parse(text);
    } catch {
      return;
    }
    // The server's own words are read off the same object through this shape: `s` and `word` mean one
    // thing to a state or an ask and another to a pong or a hail, so they are never read as both.
    const server = msg as unknown as ServerWord;
    switch (msg.t) {
      case 'hail':
        // The server speaks first. An old relay never sends this and a browser that never hears it goes
        // on as it always has; nothing here can run twice, because a hail comes once per line.
        window.clearTimeout(this.hailTimer);
        this.hailTimer = 0;
        // The world's clock, from the greeting: the day and the weather follow it from here on, and the
        // round trips below sharpen it. The hello follows the claim, never the other way about.
        sharedClock.hail(Number(server.now), Number(server.dayMs) || undefined, Number(server.dayAt) || undefined, Number(server.dayFrom) || 0);
        // Pass 2, wave 5 (maker S): the worlds the server says keep their own day (an applied star system's), for the console.
        takeServerDays(server.days);
        this.session.hail({ v: Number(server.v) || 0, now: Number(server.now) || 0, epoch: Number(server.epoch) || 0, dayMs: Number(server.dayMs) || 0, nonce: String(server.nonce ?? ''), word: server.word === 1 ? 1 : 0, ff: server.ff === 1 ? 1 : 0, story: storyHailVersion(server.story), items: Number(server.items) > 0 ? Math.floor(Number(server.items)) : 0, paint: Number(server.paint) > 0 ? Math.floor(Number(server.paint)) : 0, props: Number(server.props) > 0 ? Math.floor(Number(server.props)) : 0, homes: Number(server.homes) > 0 ? Math.floor(Number(server.homes)) : 0, progress: Number(server.progress) > 0 ? Math.floor(Number(server.progress)) : 0, gear: Number(server.gear) > 0 ? Math.floor(Number(server.gear)) : 0, veh: Number(server.veh) > 0 ? Math.floor(Number(server.veh)) : 0, race: Number(server.race) > 0 ? Math.floor(Number(server.race)) : 0, tickets: Number(server.tickets) > 0 ? Math.floor(Number(server.tickets)) : 0, states: cleanStates(server.states), tools: server.tools === 'admin' ? 'admin' : 'everyone' });
        // The world states it keeps, which an arrival on a world with states was waiting on (null: a server before them).
        this.onStates(this.session.worldStates, 'hail');
        // A hail that came in after the wait had already run out: this browser said hello ahead of its
        // claim, and a server that asks for a join word threw that hello away without a word about it.
        // Now that it has claimed, the hello is said again. A server that asks for no word kept the
        // first one, and a second would cost this browser the welcome it is owed.
        if (this.greetedEarly && server.word === 1) this.greeted = false;
        this.greetedEarly = false;
        this.greet();
        // A hello that went at once, before the server had said which wire it speaks, said this browser's
        // own. A relay of the third wire records a browser's version only when it is exactly its own and
        // passes a creature's bite on only to one it recorded, so it is said again in the server's version;
        // the second wire's relay read no version at all and is not sent a second hello it has no use for.
        const v = this.session.helloVersion();
        if (this.greeted && this.hello && this.helloSaid > v && v >= HELLO_VERSION_READ) this.sayHello(this.hello);
        // The round trips are only worth taking while the clock really is the server's: a greeting
        // whose clock could not be true leaves the day on this machine's own, and a timer asking
        // nothing every few seconds for the life of the page is worse than no timer at all.
        if (sharedClock.shared) {
          this.ping();
          window.clearInterval(this.pingTimer);
          this.pingTimer = window.setInterval(() => this.ping(), PING_TICK);
        }
        break;
      case 'pong':
        sharedClock.pong(Number(server.c), Number(server.s));
        break;
      case 'day':
        // The world's admin changed how long a day is. The new length comes with the anchor the server
        // made as it changed it, so the day goes on from the hour it was at; a refusal is a word for the
        // one who asked. Nothing else of the clock moves, so the weather does not either.
        if (server.do === 'refused') this.onNotice(typeof server.why === 'string' ? server.why.slice(0, 160) : 'the server would not change the day');
        else if (Number(server.dayMs) > 0) sharedClock.dayWord(Number(server.dayMs), Number(server.dayAt) || undefined, Number(server.dayFrom) || 0);
        break;
      case 'worldStates': {
        // The world's admin changed a world's state (Restuss living or in ruins), for everybody connected; a refusal
        // is a word for the one who asked. Taken at the next arrival on that world (src/world/worldState.ts).
        if (server.do === 'refused') {
          this.onNotice(typeof server.why === 'string' ? server.why.slice(0, 160) : 'the server would not change that world');
          break;
        }
        const states = cleanStates(server.states);
        if (!states) break;
        this.session.worldStatesWord(states);
        this.onStates(states, 'word');
        break;
      }
      case 'claimed':
        // The server has us: this is what makes it a server session, not the welcome, because a server
        // with a join word answers the claim before it will listen to a hello at all.
        this.session.claimed(server.you, typeof server.keep === 'string' ? (server.keep as Settlement) : '');
        break;
      case 'settle':
        // Two copies of one character with the same change counter and a different story (decision 4).
        if (server.character && server.browser && server.server) this.session.settleAsk(String(server.character), server.browser, server.server);
        break;
      case 'settled':
        if (server.character) this.session.settled(String(server.character), String(server.take ?? ''), server.record ?? null);
        break;
      case 'refused':
        // Not the line: only the character. The server holds that id for another player and leaves the
        // line open on purpose, so the browser is still itself and can offer a different character.
        // Nothing read this word before, and such a browser sat on an open line it would never be
        // welcomed onto, with nothing anywhere to say why.
        this.session.refusedCharacter(typeof server.why === 'string' ? server.why : '');
        break;
      case 'denied':
        // The server will not have us and saying it again cannot change that, so the reconnect stops:
        // `wanted` false is what keeps a browser from asking for ever.
        this.wantedLine = false;
        this.session.denied(typeof server.why === 'string' ? server.why : '');
        // Turned away is not a line that dropped: this is a world this browser is not in, so the day
        // goes back to its own clock rather than keeping a stranger's offset for the life of the page.
        // It must come before the close, because the close's own handler keeps whatever is still shared.
        sharedClock.none();
        this.onStates(null, 'gone');
        this.socket?.close();
        this.setStatus('off', 'turned away');
        break;
      case 'taken':
        // The same character was opened in a newer browser (decision 8). This one stops wanting to
        // reconnect; without that the two would take the character off one another for ever.
        this.wantedLine = false;
        this.session.taken(typeof server.by === 'string' ? server.by : undefined);
        // The same as being turned away: this browser is out of that world, so it takes its own clock
        // back rather than keeping the server's offset with nothing to correct it.
        sharedClock.none();
        this.onStates(null, 'gone');
        this.socket?.close();
        this.clearPeers();
        this.setStatus('off', 'taken over');
        break;
      case 'welcome':
        this.id = msg.id ?? 0;
        if (this.hailTimer) {
          // A welcome with nothing said before it is the old relay answering the hello. (It cannot be
          // this browser's own hello: that waits for the hail or the wait, and both clear this timer.)
          window.clearTimeout(this.hailTimer);
          this.hailTimer = 0;
          this.session.welcomedWithoutHail();
          sharedClock.none();
          this.onStates(null, 'hail');
        }
        this.session.welcome({ id: msg.id, v: Number(server.v) || 0, ff: server.ff === 1 ? 1 : 0 });
        for (const p of msg.peers ?? []) {
          this.peers.set(p.id, p);
          this.onJoin(p);
          if (p.state) this.onState(p.id, p.state);
        }
        break;
      case 'join':
        if (msg.id !== undefined && msg.hello) {
          const peer = { id: msg.id, hello: msg.hello, state: null };
          this.peers.set(msg.id, peer);
          this.onJoin(peer);
        }
        break;
      case 'hello':
        if (msg.id !== undefined && msg.hello) {
          const peer = this.peers.get(msg.id);
          if (peer) {
            peer.hello = msg.hello;
            this.onHello(peer);
          }
        }
        break;
      case 'leave':
        if (msg.id !== undefined) {
          this.peers.delete(msg.id);
          this.onLeave(msg.id);
        }
        break;
      case 'state':
        if (msg.id !== undefined && msg.p) {
          const peer = this.peers.get(msg.id);
          // `veh` and `in` never both: the server keeps one or the other (server/vehicleWire.mjs's
          // `cleanRide`), and `rideFields` is that rule on this side, over a field that is checked
          // rather than trusted -- a far end on another build can send a hull with no place in it,
          // and a throw here would cost every message after it. A state also arrives this way from
          // the roster a server sends on joining, which no live message has been through.
          // The head's pitch is a byte or it is nothing: a far end on another build may send
          // anything, and a number that is not one leaves the head level rather than throwing.
          const pitch = typeof msg.pt === 'number' && Number.isFinite(msg.pt) ? Math.min(255, Math.max(0, Math.round(msg.pt))) : undefined;
          // The blade in the air, the grappling hook's rope and the points of it on a third player's vehicle: each
          // copied when it is a list, and read for what it is where it is used. This rebuild once left the blade out,
          // so nobody ever saw another player's thrown saber in flight.
          const state: PeerState = { p: msg.p, h: msg.h ?? 0, s: msg.s ?? 'idle', v: msg.v ?? 0, m: !!msg.m, sab: !!msg.sab, q: msg.q, ...(pitch === undefined ? {} : { pt: pitch }), ...rideFields(msg.in, msg.veh), ...(msg.j === 1 ? { j: 1 as const } : {}), ...(Array.isArray(msg.tb) ? { tb: msg.tb } : {}), ...(Array.isArray(msg.gr) ? { gr: msg.gr } : {}), ...(Array.isArray(msg.grf) ? { grf: msg.grf } : {}) };
          if (peer) peer.state = state;
          this.onState(msg.id, state);
        }
        break;
      case 'emote':
        // An empty clip is the end of a dance or a sit: the figure goes back to what it was doing.
        if (msg.id !== undefined && typeof msg.clip === 'string') this.onEmote(msg.id, msg.clip);
        break;
      case 'ask':
        // Checked here as well as at the relay: a word is acted on, and an unknown one must do nothing.
        if (msg.id !== undefined && (msg.word === 'dock' || msg.word === 'allow' || msg.word === 'refuse' || msg.word === 'undock')) this.onAsk(msg.id, msg.word);
        break;
      case 'group':
      case 'chat':
      // Travelling together: where a member of this group is crossing to, and where they came out.
      // It reaches this browser from members on other worlds as well, which is the point of it, and
      // what it means belongs to src/net/travelTogether.ts.
      case 'cross':
      // A room of the group's copy of a dungeon opened at a member's keypad: what it means belongs to the
      // dungeons' own rules in main.ts (`heardUnlock`).
      case 'unlock':
      // Racing together: the leader's call, a member joining, the laps, the finish and dropping out. To the group alone;
      // what it means belongs to src/net/raceNet.ts.
      case 'race':
      // The fight between players: the bolts that cross, where each one landed, a blade turning one
      // away, health, death and the duel. Handed over whole, as the group's words are, because what
      // they mean belongs to src/net/combatNet.ts and not here.
      case 'shot':
      case 'end':
      case 'hurt':
      case 'blocked':
      case 'health':
      case 'died':
      // The world's creatures: what an admin has stood in this world, what has gone, and which of
      // them this browser has been given to think for. Handed over whole, as the group's words are;
      // what they mean belongs to src/net/owned.ts, and the socket reads none of it.
      case 'spawn':
      case 'keep':
      // What a character owns, and a trade between two players: the server's list coming down, and
      // the window each side is looking at. Handed over whole, as the group's words are; what they
      // mean belongs to src/net/trade.ts, and nothing of an item is read here.
      case 'items':
      case 'trade':
      // The world's creatures as they cross: where the ones another browser thinks for have got to,
      // one of them gone, and a blow somebody struck against one this browser keeps. Handed over
      // whole, as the group's words are; what they mean belongs to src/net/npcNet.ts.
      case 'npcState':
      case 'npcGone':
      case 'npcHurt':
      // ...and a blow one of them struck this player at the browser that keeps it.
      case 'npcBlow':
      // The places two players can both want: the server's answer to a claim on a station's dock
      // lane or on the spot on a hull that one ship rides another on. Handed over whole, as the
      // group's words are; what it means belongs to src/space/docking.ts.
      case 'spot':
      // The buildings players have put down on this world: the list handed over on arriving, and
      // one going up, moving (a server whose hail says `homes: 2`) or coming down while you are standing
      // there. Handed over whole, as the group's words are; what they mean belongs to src/net/homes.ts.
      case 'homes':
      case 'homeUp':
      case 'homeMoved':
      case 'homeDown':
      case 'homeNo':
      // The props players have put down on this world, which a server whose hail says `props` keeps: the
      // list handed over on arriving, and one going up, moving or coming down. What they mean belongs to
      // src/net/propsKept.ts.
      case 'props':
      case 'propUp':
      case 'propMoved':
      case 'propDown':
      case 'propNo':
      // What a character has to spend: the answer to asking, and the answer to a spend, which is the only
      // thing that lets a fare paid with a server go on to the ride. This case was missing for as long as
      // the purse has existed, so every spend with a server waited for ever and the balance read nought;
      // `tools/swg/tests/netRoutes.test.ts` now fails for any word the server sends that has no case here.
      case 'purse':
      // The travel tickets this character holds, with a server whose hail says it keeps them: the whole list, in answer to
      // what this browser said of it. What they mean belongs to src/net/tickets.ts.
      case 'tickets':
      // The character's story book: the server's copy coming down in pieces, a request for this browser's,
      // a batch of changes and a refusal. What they mean belongs to src/story/bookClient.ts.
      case 'story':
      // The character's progress, with a server whose hail says it holds it: the server's record, a request for this
      // browser's, a batch the server worked out and a refusal. What they mean belongs to src/progress/progressClient.ts.
      case 'progress':
      case 'duel':
        // The group and the words players type: handed over whole to whoever owns them. Nothing is
        // read here, so this switch does not have to grow a case for every word a group can say.
        this.onWord(msg as unknown as Record<string, unknown>);
        break;
    }
  }
}
