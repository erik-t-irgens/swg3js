// The kept rides and ships at play: which vehicle of the world is which thing, a call, a thing put away, what a wreck and a ship that
// was blown up come to, a repair under way, what was left standing stood again, and nobody left in space without a ship.
//
// It knows no three and no page: what only the game can do is asked of it (`OwnDeps`), so the whole of it is run in node against a world
// made of stand-ins (`ownPlay.test.ts`). A vehicle that is out is this thing's for as long as it stands; its state is read off it when
// that matters (`note`) and never in a frame.
//
// Rule for this folder (node runs it with type stripping): every value import with its `.ts`, no parameter properties.

import type { Belongings } from './belongings.ts';
import { cleanHurt, type OwnPlace, type OwnState, type OwnThing } from './record.ts';
import { KEPT_TUNE } from './ownTune.ts';
import { blownUp, canPatch, droidMends, isHurt, isWreck, keptOf, limps, mendWork, nearestMend, partWord, sharesOf, whyNotCall, type CallKind, type CallSpot, type MendPlace, type ShipShares } from './rules.ts';

/** What is read of a vehicle and done to it. */
export interface OwnVehicle {
  hp: number;
  readonly maxHp: number;
  readonly destroyed: boolean;
  readonly disposed: boolean;
  readonly airborne: boolean;
  readonly inRoom: boolean;
  readonly heading: number;
  readonly pos: { readonly x: number; readonly y: number; readonly z: number };
  readonly spec: { readonly ship?: boolean; readonly animal: boolean; readonly label: string; readonly kind: string; readonly maxSpeed: number; readonly boostSpeed: number };
  readonly def: { readonly id: string; readonly kind: string; readonly hybrid?: { readonly cockpit: string; readonly engines: string } | null } | null;
  readonly combat: { shares(): ShipShares; restore(c: ShipShares): void; repair(): void } | null;
  /** The share of its speed it goes at: 1 but for one that limps. */
  setLimp(share: number): void;
}

/** A ship of the player's that was blown up and was not kept: what it was, and how, so it can come back all the same in space. */
export interface LostShip<V extends OwnVehicle> {
  def: NonNullable<V['def']>;
  shares: ShipShares;
}

export interface OwnDeps<V extends OwnVehicle> {
  book: Belongings;
  /** Milliseconds. */
  now(): number;
  say(text: string): void;
  /** The world's edit key, '' with none under the player. */
  world(): string;
  space(): boolean;
  /** The world is being left, or none is in: what goes now goes with it, and its place is where it stood. */
  leaving(): boolean;
  /** Whether the game runs for the player: in the world, alive, on no journey. */
  live(): boolean;
  /** What the player rides, flies or stands in, whosever it is. */
  ridden(): V | null;
  /** Whether a vehicle is the player's: no computer flies it, and no shuttle. */
  ours(v: V): boolean;
  /** Whether the player has a ship of their own about, kept or not. */
  hasShip(): boolean;
  at(): { readonly x: number; readonly y: number; readonly z: number; readonly heading: number };
  spot(): CallSpot;
  /** What a thing is called and how it is taken; null for one this install has not got. */
  about(t: OwnThing): { name: string; kind: CallKind } | null;
  /** Stand a thing beside the player, or exactly at a place. Throws `NO_ROOM`, or whatever went wrong in words. */
  stand(t: OwnThing, state: OwnState | undefined, at: OwnPlace | null): Promise<V>;
  /** One that is out brought beside the player, or why not in words. */
  bring(v: V): string;
  /** Taken out of the world (`World.disposeVehicle`, which tells `gone`). */
  remove(v: V): void;
  /** The places of this world that repair, and where the player is in their frame. */
  places(): readonly MendPlace[];
  /** Pay, and only then `then`. */
  spend(credits: number, what: string, then: () => void): void;
  /** Whether a vehicle is the one a race is run on: what a race does to it is no wreck. */
  racing(v: V): boolean;
  /** Whether an astromech sits in a ship's socket. */
  droid(t: OwnThing): boolean;
  /** Adrift with no ship: one comes, the kept one given or the one that was lost, or else any. */
  rescue(t: OwnThing | null, lost: LostShip<V> | null): Promise<void>;
}

/** A repair under way. */
export interface MendJob {
  thing: string;
  how: 'garage' | 'field';
  left: number;
  seconds: number;
  credits: number;
}

export class OwnPlay<V extends OwnVehicle> {
  readonly deps: OwnDeps<V>;
  readonly book: Belongings;
  /** The thing being prepared now, '' for none: one at a time. */
  calling = '';
  job: MendJob | null = null;
  private readonly outs = new Map<string, V>();
  private readonly names = new WeakMap<V, string>();
  /** The thing whose hull a race has just lost, until its put-back (`back`). */
  private raced = '';
  private lost: LostShip<V> | null = null;
  private second = 0.5;
  private noteIn = 0.5;
  private adrift = 0.5;
  private rescuing = false;
  private standing = false;

  constructor(deps: OwnDeps<V>) {
    this.deps = deps;
    this.book = deps.book;
  }

  /** The thing whose hull a race has just lost, or '': what its put-back is stood as. */
  get racedThing(): string {
    return this.raced;
  }

  thingOf(v: V | null | undefined): string {
    return (v && this.names.get(v)) ?? '';
  }

  vehicleOf(thing: string): V | null {
    return this.outs.get(thing) ?? null;
  }

  /** What this is called at the head of a line of the message line, which one row holds: too long a name is 'It'. */
  private named(t: OwnThing, rest: string, most = 56): string {
    const name = this.deps.about(t)?.name ?? 'It';
    return `${name.length + rest.length <= most ? name : 'It'}${rest}`;
  }

  private kindOf(t: OwnThing): CallKind {
    return this.deps.about(t)?.kind ?? (t.kind === 'ship' ? 'ship' : 'ride');
  }

  /** A vehicle is this thing from now on. */
  bind(v: V, thing: string): void {
    this.outs.set(thing, v);
    this.names.set(v, thing);
  }

  /** A vehicle as the record has its thing: worn, limping, its parts broken. */
  dress(v: V, thing: string): void {
    const t = this.book.thing(thing);
    if (!t) return;
    const s = this.book.state(thing);
    if (v.combat) {
      if (isHurt(s)) v.combat.restore(sharesOf(s));
      return;
    }
    if (s?.hp !== undefined) v.hp = (v.maxHp * s.hp) / 100;
    v.setLimp(limps(this.kindOf(t), s) ? KEPT_TUNE.limpSpeed : 1);
  }

  // --- keeping -------------------------------------------------------------------------------------------------------

  /** Keep what the player rides or stands beside: it is this thing from now on, as worn as it is. Answers its name, or why not. */
  keepVehicle(v: V, more: OwnState = {}): { thing: string } | { why: string } {
    const def = v.def;
    if (!def) return { why: "That one can't be kept." };
    const had = this.thingOf(v);
    if (had) return { thing: had };
    const ship = !!v.spec.ship;
    const as = v.spec.kind !== def.kind ? { as: v.spec.kind } : {};
    const got = this.book.add(ship ? 'ship' : 'ride', def.hybrid?.cockpit ?? def.id, this.deps.now(), { ...more, ...as, ...(def.hybrid ? { engines: def.hybrid.engines } : {}) });
    if ('why' in got) return got;
    this.bind(v, got.thing);
    this.note(v);
    return got;
  }

  // --- calling and putting away --------------------------------------------------------------------------------------

  /**
   * Call a thing: the one that is out comes from where it stands, one that is not is stood as the record has it. Answers '' when it is
   * here, or why not in words; whoever asked says them.
   */
  async call(thing: string): Promise<string> {
    const t = this.book.thing(thing);
    if (!t) return "That one isn't kept any more.";
    const about = this.deps.about(t);
    if (!about) return "This install hasn't got that one.";
    if (this.calling) return 'One is on its way already.';
    const why = whyNotCall(about.kind, this.book.state(thing), this.deps.spot());
    const out = this.outs.get(thing) ?? null;
    if (out && out === this.deps.ridden()) return "You're on it.";
    if (why) return why;
    if (this.job?.thing === thing) return "It's being repaired.";
    if (out) {
      const no = this.deps.bring(out);
      if (!no) this.note(out);
      return no;
    }
    this.calling = thing;
    try {
      const v = await this.deps.stand(t, this.book.state(thing), null);
      this.settle(v, thing);
      return '';
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    } finally {
      this.calling = '';
    }
  }

  /** One just stood: dressed as it is kept, its place written. */
  settle(v: V, thing: string): void {
    this.bind(v, thing);
    this.dress(v, thing);
    this.note(v);
  }

  /** Put a thing away: out of the world, kept as worn as it is. Answers '' or why not. */
  away(thing: string): string {
    const v = this.outs.get(thing);
    if (!v) {
      this.book.word({ do: 'state', thing, clear: ['at'] });
      return '';
    }
    if (v === this.deps.ridden()) return "Get off it first.";
    this.note(v);
    this.deps.remove(v);
    this.book.word({ do: 'state', thing, clear: ['at'] });
    return '';
  }

  /** No longer kept: one that is out stays where it stands, and is nobody's. */
  drop(thing: string): void {
    const v = this.outs.get(thing);
    if (v) this.names.delete(v);
    this.outs.delete(thing);
    if (this.job?.thing === thing) this.job = null;
    this.book.word({ do: 'drop', thing });
  }

  // --- what becomes of one that is out -------------------------------------------------------------------------------

  /** How a vehicle that is out is, written down: its wear, and its place where it stands on a world's own ground. */
  note(v: V): void {
    const thing = this.thingOf(v);
    const t = thing ? this.book.thing(thing) : null;
    if (!t || v.disposed || v.destroyed) return;
    const was = this.book.state(thing);
    const set: OwnState = {};
    const clear: (keyof OwnState)[] = [];
    if (v.combat) {
      const now = keptOf(v.combat.shares());
      const hurt = cleanHurt(now.hurt);
      set.hp = now.hp;
      if (hurt) set.hurt = hurt;
      else clear.push('hurt');
      // A droid's work is counted from when something broke; with nothing broken there is nothing to count.
      const broken = hurt && Object.values(hurt.parts).some((left) => left <= 0);
      if (!broken) clear.push('since');
      else if (was?.since === undefined) set.since = this.deps.now();
    } else set.hp = Math.max(0.1, (v.hp / v.maxHp) * 100);
    if (v.spec.boostSpeed > 0) set.top = Math.max(v.spec.maxSpeed, v.spec.boostSpeed) * 3.6 * (this.deps.space() ? 2 : 1);
    const world = this.deps.world();
    if (world && !this.deps.space() && !v.inRoom && !v.airborne) set.at = { world, p: [v.pos.x, v.pos.y, v.pos.z], h: v.heading };
    else clear.push('at');
    if (same(was, set, clear)) return;
    this.book.word({ do: 'state', thing, set, clear });
  }

  /** Everything that is out, written down: as the character is saved, and before a world is left. */
  noteAll(): void {
    for (const v of this.outs.values()) this.note(v);
  }

  /** The ship the player flies is the one an arrival in space comes in from now on. */
  flew(v: V | null): void {
    const thing = this.thingOf(v);
    if (thing && v?.spec.ship && this.book.rec?.flown !== thing) this.book.word({ do: 'flown', thing });
  }

  /**
   * A vehicle is about to leave the world for good, whichever way: blown up, put away, or with the world it stood in. Told by the one
   * place every vehicle goes through.
   */
  gone(v: V): void {
    const thing = this.thingOf(v);
    if (v.destroyed && v.combat && !thing && v.def && this.deps.ours(v)) this.lost = { def: v.def, shares: v.combat.shares() };
    if (!thing) return;
    const t = this.book.thing(thing);
    this.outs.delete(thing);
    this.names.delete(v);
    if (!t) return;
    if (this.job?.thing === thing && v.destroyed) this.job = null;
    if (v.destroyed && this.deps.racing(v)) {
      // A race puts its rider back on a whole one: no wreck, and the same thing (`back`).
      this.raced = thing;
      this.book.word({ do: 'state', thing, clear: ['at'] });
    } else if (v.destroyed && v.combat) {
      const left = blownUp(v.combat.shares(), KEPT_TUNE);
      this.book.word({ do: 'state', thing, set: { hp: left.hp, hurt: left.hurt, since: this.deps.now() }, clear: ['at'] });
      this.deps.say(this.named(t, ' is badly broken, but still yours.'));
    } else if (v.destroyed) {
      this.book.word({ do: 'state', thing, set: { hp: 0 }, clear: ['at'] });
      this.deps.say(this.named(t, this.kindOf(t) === 'animal' ? ' is badly hurt, but still yours.' : ' is a wreck, but still yours.'));
    } else if (!this.deps.leaving()) this.book.word({ do: 'state', thing, clear: ['at'] });
    this.book.flush();
  }

  /** A race put its rider back on a whole hull: the thing that was lost is that one. */
  back(v: V): void {
    if (this.raced && this.book.thing(this.raced)) {
      this.bind(v, this.raced);
      this.note(v);
    }
    this.raced = '';
  }

  // --- repairs -------------------------------------------------------------------------------------------------------

  /** Where a thing is repaired on this world, how far that is and whether the player stands there. */
  mendPlace(t: OwnThing): ReturnType<typeof nearestMend> {
    const at = this.deps.at();
    return nearestMend(this.deps.places(), this.kindOf(t), at.x, at.z, KEPT_TUNE);
  }

  /** Begin a repair: at the place that does it, or where one stands for a wreck's one chance. Answers '' or why not. */
  mend(thing: string, how: 'garage' | 'field'): string {
    const t = this.book.thing(thing);
    if (!t) return "That one isn't kept any more.";
    if (this.job) return 'One repair at a time.';
    const kind = this.kindOf(t);
    const s = this.book.state(thing);
    if (how === 'field') {
      if (!canPatch(kind, s, KEPT_TUNE)) return 'It needs a garage now.';
      this.job = { thing, how, left: KEPT_TUNE.fieldSeconds, seconds: KEPT_TUNE.fieldSeconds, credits: 0 };
      return '';
    }
    const out = this.outs.get(thing);
    if (out) this.note(out);
    if (!isHurt(this.book.state(thing))) return 'Nothing is wrong with it.';
    const near = this.mendPlace(t);
    if (!near?.here) return kind === 'ship' ? 'A starport repairs it.' : 'A garage repairs it.';
    if (out && !this.close(out)) return 'It has to be here: call it first.';
    const work = mendWork(kind, this.book.state(thing), KEPT_TUNE);
    this.job = { thing, how, left: work.seconds, seconds: work.seconds, credits: work.credits };
    return '';
  }

  /** Whether one that is out stands near enough to be worked on. */
  private close(v: V): boolean {
    const at = this.deps.at();
    return v === this.deps.ridden() || Math.hypot(v.pos.x - at.x, v.pos.z - at.z) <= KEPT_TUNE.portReach;
  }

  /** A repair done: nothing is paid before it is. */
  private finish(job: MendJob): void {
    const t = this.book.thing(job.thing);
    if (!t) return;
    if (job.how === 'field') {
      this.book.word({ do: 'state', thing: job.thing, set: { hp: KEPT_TUNE.limpHp, field: 1 } });
      this.deps.say(this.named(t, ' goes again, but it limps.'));
      return;
    }
    const done = (): void => {
      this.book.word({ do: 'state', thing: job.thing, clear: ['hp', 'field', 'hurt', 'since'] });
      const v = this.outs.get(job.thing);
      if (v && !v.disposed) {
        if (v.combat) v.combat.repair();
        else {
          v.hp = v.maxHp;
          v.setLimp(1);
        }
      }
      this.deps.say(this.named(t, ' is as good as new.'));
    };
    if (job.credits > 0) this.deps.spend(job.credits, 'a repair', done);
    else done();
  }

  /** What the ships' droids have mended since something broke, out and put away alike. */
  private droids(): void {
    const rec = this.book.rec;
    if (!rec) return;
    for (const t of rec.things) {
      if (t.kind !== 'ship' || rec.state[t.thing]?.since === undefined) continue;
      const v = this.outs.get(t.thing);
      if (v?.combat && v.combat.shares().sinceHit < KEPT_TUNE.droidQuiet) {
        // Under fire nobody mends anything.
        this.book.word({ do: 'state', thing: t.thing, set: { since: this.deps.now() } });
        continue;
      }
      if (v) this.note(v);
      const s = rec.state[t.thing];
      if (s?.since === undefined || !this.deps.droid(t)) continue;
      const got = droidMends(s.hurt, s.since, this.deps.now(), KEPT_TUNE);
      if (!got) continue;
      const more = Object.values(got.hurt.parts).some((left) => left <= 0);
      this.book.word({ do: 'state', thing: t.thing, set: { hurt: got.hurt, since: got.since }, clear: more ? [] : ['since'] });
      if (v?.combat) {
        const c = v.combat.shares();
        for (const p of c.parts) {
          if (!got.mended.includes(p.slot)) continue;
          p.share = KEPT_TUNE.droidShare;
          p.down = false;
        }
        v.combat.restore(c);
      }
      if (v) this.deps.say(`Your droid has the ${partWord(got.mended[got.mended.length - 1])} working again.`);
    }
  }

  // --- what was left standing, and space -----------------------------------------------------------------------------

  /** One thing left standing near the player on this world that is not stood yet, or null. */
  private leftNear(): OwnThing | null {
    const rec = this.book.rec;
    const world = this.deps.world();
    if (!rec || !world || this.standing || this.calling || this.deps.space()) return null;
    const me = this.deps.at();
    for (const t of rec.things) {
      const s = rec.state[t.thing];
      if (!s?.at || s.at.world !== world || s.house || this.outs.has(t.thing)) continue;
      if (Math.hypot(s.at.p[0] - me.x, s.at.p[2] - me.z) > KEPT_TUNE.standReach) continue;
      const about = this.deps.about(t);
      if (about && !isWreck(about.kind, s)) return t;
    }
    return null;
  }

  /**
   * One thing left standing near the player is stood there again. One left under the player's own feet (they left the game on it) comes
   * beside them instead. Answers whether one was.
   */
  async standLeft(): Promise<boolean> {
    const t = this.leftNear();
    const s = t && this.book.state(t.thing);
    if (!t || !s?.at) return false;
    const me = this.deps.at();
    this.standing = true;
    try {
      const v = await this.deps.stand(t, s, Math.hypot(s.at.p[0] - me.x, s.at.p[2] - me.z) < 4 ? null : s.at);
      if (this.outs.has(t.thing) || !this.book.thing(t.thing)) this.deps.remove(v);
      else this.settle(v, t.thing);
      return true;
    } catch {
      // No room where it stood, or the world went: it is put away, and comes when it is called.
      if (!this.deps.leaving()) this.book.word({ do: 'state', thing: t.thing, clear: ['at'] });
      return false;
    } finally {
      this.standing = false;
    }
  }

  /** The kept ship an arrival in space comes in: the one flown last, else any. */
  shipToFly(): OwnThing | null {
    const rec = this.book.rec;
    if (!rec) return null;
    const flown = rec.flown ? this.book.thing(rec.flown) : null;
    if (flown && this.deps.about(flown)) return flown;
    return rec.things.find((t) => t.kind === 'ship' && this.deps.about(t)) ?? null;
  }

  private spaceStep(dt: number): void {
    if (!this.deps.space() || this.rescuing || this.calling || this.deps.ridden() || this.deps.hasShip()) {
      this.adrift = 0;
      return;
    }
    this.adrift += dt;
    if (this.adrift < KEPT_TUNE.spaceSeconds) return;
    this.adrift = 0;
    this.rescuing = true;
    const lost = this.lost;
    this.lost = null;
    const mine = lost ? null : this.shipToFly();
    void this.deps
      .rescue(mine, lost)
      .catch((err) => this.deps.say(err instanceof Error ? err.message : String(err)))
      .finally(() => (this.rescuing = false));
  }

  /** Once a frame, in seconds of real time: clocks alone, and once a second whatever is due. */
  step(dt: number): void {
    this.book.step(dt);
    const job = this.job;
    if (job) {
      job.left -= dt;
      const t = this.book.thing(job.thing);
      if (!t) this.job = null;
      else if (job.left <= 0) {
        this.job = null;
        this.finish(job);
      }
    }
    this.second += dt;
    if (this.second < 1) return;
    const passed = this.second;
    this.second = 0;
    if (!this.book.rec || !this.deps.live()) return;
    if (this.job?.how === 'garage' && !this.mendPlace(this.book.thing(this.job.thing)!)?.here) {
      this.job = null;
      this.deps.say('You left before the repair was done.');
    }
    this.flew(this.deps.ridden());
    this.droids();
    this.spaceStep(passed);
    if (this.leftNear()) void this.standLeft();
    this.noteIn += passed;
    if (this.noteIn < KEPT_TUNE.noteSeconds) return;
    this.noteIn = 0;
    // Where each stands and how worn it is, so a page that dies loses half a minute of it at the most.
    this.noteAll();
  }

  /** The character left: nothing that is out is anybody's, and what was under way is not finished for the next one. */
  leave(): void {
    this.noteAll();
    this.outs.clear();
    this.job = null;
    this.raced = '';
    this.lost = null;
    this.book.use(null);
  }
}

/** Whether a state says already what is about to be written: a place within a step, wear within a tenth, and nothing to take off. */
function same(was: OwnState | undefined, set: OwnState, clear: readonly (keyof OwnState)[]): boolean {
  for (const k of clear) if (was?.[k] !== undefined) return false;
  if (Math.abs((was?.hp ?? 100) - (set.hp ?? 100)) > 0.1) return false;
  if (set.since !== undefined) return false;
  if (set.top !== undefined && Math.round(set.top) !== was?.top) return false;
  if (set.hurt && JSON.stringify(set.hurt) !== JSON.stringify(was?.hurt ?? null)) return false;
  if (set.at) {
    const a = was?.at;
    if (!a || a.world !== set.at.world || Math.abs(a.p[0] - set.at.p[0]) > 0.5 || Math.abs(a.p[1] - set.at.p[1]) > 0.5 || Math.abs(a.p[2] - set.at.p[2]) > 0.5 || Math.abs(a.h - set.at.h) > 0.1) return false;
  }
  return true;
}
