// The guns of the ship you are aboard, run: you at one of them, computers at the others, or your trigger at the controls calling
// them all onto your mark. The rules are `gunSeats.ts`'s and the guns' own `turretAim.ts`'s; here they meet a real ship, its
// turning parts (`turretParts.ts`), its fight and whoever is in sight.
//
// Once a frame, after the hulls have moved: every gun carried along with the ship, everybody's hands, the guns after the aims, the
// shots, and the model's parts as the guns stand. In that order nothing acts on where anything was a frame ago (a gun that
// answered a frame late missed twice as often, and more at thirty frames than at a hundred and forty), and a bolt that leaves here
// is drawn at the end of its barrel: the bolts already in the air have moved by then. Everything is by the hull as it is drawn (its
// group), which is what one looks along.
//
// One ship at a time, the one the player is aboard. With the switch off, or aboard a ship whose guns don't turn, there is nobody
// here (`ship` is null) and the ship fires as it always did, its parts laid back.
//
// Plain three, no Rapier and no DOM. A step makes nothing; a shot is an event, and makes what a shot makes.
import * as THREE from 'three';
import { SHIPS_WITH_GUNNERS, findTurrets, layBack, lookRound, type TurretParts } from '../vehicles/turretParts.ts';
import { CONTROLS, GunMark, SHIP_GUNS, gunsTurn, helperGrade, isCalled, mayFight, mayHave, nextSeat, seatHands, skillInto, skillLevel, type GunSeat } from './gunSeats.ts';
import { isDown, type ShipCondition } from './shipDamage.ts';
import type { V3 } from './shipFlight.ts';
import { LEAD, SHIP_FLIGHT, leadTurningOf } from './shipHand.ts';
import { CLASS_BASE, type WeaponStat } from './shipStats.ts';
import { GUNNERS, carryTurret, handsDown, keepClear, newGunner, newTurret, reachesOf, stepGunnerOf, swingTurret, turnAimOf, type GunnerSkill, type Seen, type Sights } from './turretAim.ts';

/** What is read of a ship's fight (`ShipCombat`). */
export interface GunFight {
  readonly cond: ShipCondition;
  readonly stats: { readonly refire: number };
  /** Which of the ship's guns its own clock may take next; null for any. */
  only: Uint8Array | null;
  /** How much longer its guns take between shots for what is knocked down or holds it. */
  readonly slowed: number;
  readonly tally: { shots: number };
  takeShot(): number;
  weaponOfGun(i: number): WeaponStat;
}
/** What is read of a ship (`Vehicle`). */
export interface CrewShip {
  readonly def: { readonly id: string } | null;
  readonly group: THREE.Object3D;
  readonly guns: readonly { readonly node?: THREE.Object3D; readonly slot?: string | null }[];
  readonly combat: GunFight | null;
  readonly fit: { readonly droid: string | null } | null;
  readonly refits: number;
  readonly spec: { readonly big?: boolean; readonly label: string };
  readonly disposed: boolean;
  readonly ghosted: boolean;
  going(out: THREE.Vector3): THREE.Vector3;
}
/** What is read of a ship in sight. */
export interface SightShip {
  readonly group: THREE.Object3D;
  middle(out: THREE.Vector3): THREE.Vector3;
  going(out: THREE.Vector3): THREE.Vector3;
}

/** The part of a ship's controls one lets go of (`DriveInput`). */
export interface ShipKeys {
  throttle: number;
  steer: number;
  strafe?: number;
  heading?: number | null;
  boost: boolean;
  hop: boolean;
  up: boolean;
  down: boolean;
  vertical?: number;
  pull?: number;
  drift?: boolean;
}
/**
 * Nobody at the controls while you are at a gun: every key up. The ship goes on at the speed it has, the way it points, and is still
 * eased up over the ground ahead of it as under a pilot who lets it be. (Somebody who flies it meanwhile fills the same record
 * with the hands of `pilotHand.ts`.)
 */
export function keysUp(d: ShipKeys): void {
  d.throttle = d.steer = d.strafe = d.vertical = d.pull = 0;
  d.heading = null;
  d.boost = d.hop = d.up = d.down = d.drift = false;
}

/** A ship in sight, and how its velocity has lately changed. */
class InSight implements Seen {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  readonly acc = new THREE.Vector3();
  readonly nose = new THREE.Vector3(0, 0, 1);
  foe = false;
  yours = false;
  ship: SightShip | null = null;
  seen = 0;
}
const SIGHTS = 32;
/** Nobody at all: what a gunner who has to wait is shown. */
const NOBODY: Sights = { list: [], n: 0 };

/** One gun of the ship, with its seat, its gunner and its clock. */
export class ShipGun {
  readonly parts: TurretParts;
  readonly turret = newTurret();
  readonly gunner = newGunner();
  readonly seat: GunSeat;
  /** Seconds to its next shot by its own clock (under nought by what the frame came late), and the barrel that fires it. */
  wait = 0.5;
  barrel = 0;
  /** Called onto the mark of whoever is at the controls, and on it. */
  called = false;
  ready = false;
  constructor(parts: TurretParts) {
    this.parts = parts;
    this.seat = { name: parts.name, hands: 'none', down: false };
    this.wait = 0;
  }
}

const RAD = Math.PI / 180;
/** A gun within this of where it is aimed sends its bolt to the very point aimed at; further off it is still on its way, and the bolt goes along the barrel. */
const NEARLY = Math.cos(3 * RAD);
/** A called gun fires once it is within this of the mark. */
const ON_MARK = Math.cos(1.5 * RAD);
/** Where the barrels' lines meet with nobody to aim at (m), and the nearest they ever do. */
const CONVERGE = 300;
const NEAREST = 60;

export class ShipGunners {
  ship: CrewShip | null = null;
  guns: ShipGun[] = [];
  /** The gun you sit at, or `CONTROLS`. */
  yours = CONTROLS;
  /** What the ship has to work its guns with, 1 to 6; 0 for nothing. */
  grade = 0;
  /** At your gun: where your bolts should go (from the gun's middle it is `leadWay`), whether there is such a place, and whether you are on it. */
  readonly lead = new THREE.Vector3();
  readonly leadWay = new THREE.Vector3(0, 0, 1);
  leadOn = false;
  onLead = false;
  /**
   * What you ask for this step: the mouse across your view (rad), the trigger, the next target. And `rest`: the ship is down on its
   * gear, where nobody works its guns and nobody sits at one, and they lie along their own ahead.
   */
  readonly ask = { dt: 0.5, right: 0.5, down: 0.5, fire: false, next: false, rest: false };
  /** From the controls: the guns called onto `at`, a place from the ship's own (so that it goes along with the ship), or each onto its own lead on `of`. */
  readonly call = { on: false, at: new THREE.Vector3(), of: null as SightShip | null };
  /** A shot has left: gun `i` of the ship's, from there, that way. The caller makes the bolt. */
  shoot: (i: number, from: THREE.Vector3, way: THREE.Vector3) => void = () => {};
  /** Something to say to the player. */
  say: (words: string) => void = () => {};
  /** A pause between two portions of a longer work. */
  breath: () => Promise<void> = () => new Promise((done) => setTimeout(done, 0));
  private seats: GunSeat[] = [];
  private readonly sights = { list: Array.from({ length: SIGHTS }, () => new InSight()), n: 0 };
  private round = 0;
  private refits = -1;
  private readonly mark = new GunMark();
  private readonly skill: GunnerSkill = { ...GUNNERS.good };
  private readonly had = { droid: null as string | null, skill: Number.NaN, better: Number.NaN };
  private only = new Uint8Array(0);
  private told: CrewShip | null = null;
  /** What each gun knew of its own ship when it was last left, by its part, and the refit that was then: known again at once on the way back. */
  private readonly known = new WeakMap<THREE.Object3D, { refits: number; rim: Float64Array }>();
  private readonly own = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private readonly rel = new THREE.Vector3();
  private readonly out = new THREE.Vector3();
  /** What a shot is handed: which barrel, and how far off the one aimed at is; and how far the gun last asked about reaches (m). */
  private readonly pick = { k: 0, far: 0.5, range: 0.5 };

  /** Whether you are at a gun. */
  get manned(): boolean {
    return this.yours !== CONTROLS;
  }
  /** The gun you are at, or null. */
  get mine(): ShipGun | null {
    return this.yours === CONTROLS ? null : (this.guns[this.yours] ?? null);
  }
  /** Whom you are after at your gun. */
  get target(): SightShip | null {
    return this.manned ? ((this.mark.on as InSight | null)?.ship ?? null) : null;
  }

  /**
   * The ship you are aboard, every step, or null: its guns found the first time it is, again after a refit, and laid back where it
   * is left or refitted or the switch goes off. (One with no fight of its own, which is without the ships' combat file, fires as it
   * always did: there are no clocks for its guns to go by.)
   */
  aboard(v: CrewShip | null): void {
    const now = v !== null && !v.disposed && v.combat !== null && gunsTurn() && SHIPS_WITH_GUNNERS.has(v.def?.id ?? '') ? v : null;
    if (now === this.ship && (now === null || now.refits === this.refits)) return;
    const seat = now === this.ship ? this.yours : CONTROLS;
    if (this.ship) this.letGo();
    if (!now) return;
    this.ship = now;
    this.refits = now.refits;
    this.guns = findTurrets(now).map((p) => new ShipGun(p));
    this.seats = this.guns.map((g) => g.seat);
    this.only = new Uint8Array(now.guns.length);
    this.yours = mayHave(this.seats, seat) ? seat : CONTROLS;
    const guns = this.guns;
    const fresh: TurretParts[] = [];
    for (const g of guns) {
      const had = this.known.get(g.parts.root);
      if (had && had.refits === now.refits) g.parts.mount.rim = had.rim;
      else fresh.push(g.parts);
    }
    if (fresh.length) void lookRound(now, fresh, () => this.breath(), () => this.guns !== guns || now.disposed);
  }
  private letGo(): void {
    for (const g of this.guns) {
      layBack(g.parts);
      if (g.parts.mount.rim !== null) this.known.set(g.parts.root, { refits: this.refits, rim: g.parts.mount.rim });
    }
    if (this.ship?.combat) this.ship.combat.only = null;
    this.guns = [];
    this.seats = [];
    this.ship = null;
    this.yours = CONTROLS;
    this.mark.on = null;
    this.sights.n = 0;
  }

  /** The key: round the controls and the guns. Where it has taken you. */
  goRound(): number {
    return this.sit(nextSeat(this.seats, this.yours));
  }
  /** To a gun, or back to the controls. Whoever had that gun lets go of it, and somebody takes the one you leave. */
  sit(i: number): number {
    const to = mayHave(this.seats, i) ? i : CONTROLS;
    if (to === this.yours) return to;
    this.yours = to;
    this.mark.on = null;
    this.mark.kept = 0;
    this.leadOn = this.onLead = false;
    const g = this.mine;
    if (g) handsDown(g.gunner);
    return to;
  }

  /** Before a step's `see`s: whoever is not seen again in this one is gone. */
  look(): void {
    this.round++;
  }
  /** A ship in sight, for the seconds of `ask`: whether it is one to shoot at, and whether the player has picked it. */
  see(ship: SightShip, foe: boolean, yours: boolean): void {
    const dt = this.ask.dt;
    const list = this.sights.list;
    let s: InSight | null = null;
    for (let i = 0; i < this.sights.n; i++) if (list[i].ship === ship) s = list[i];
    const fresh = s === null;
    if (s === null) {
      if (this.sights.n >= list.length) return;
      s = list[this.sights.n++];
      s.ship = ship;
    }
    s.seen = this.round;
    s.foe = foe;
    s.yours = yours;
    ship.middle(s.pos);
    const was = this.rel.copy(s.vel);
    ship.going(s.vel);
    const a = s.acc;
    if (fresh) a.set(0, 0, 0);
    else if (dt > 0) {
      const k = Math.min(1, dt / 0.1);
      a.x += ((s.vel.x - was.x) / dt - a.x) * k;
      a.y += ((s.vel.y - was.y) / dt - a.y) * k;
      a.z += ((s.vel.z - was.z) / dt - a.z) * k;
      // (One that hits something, or is put down elsewhere, is not turning.)
      if (a.x * a.x + a.y * a.y + a.z * a.z > 400 * 400) a.set(0, 0, 0);
    }
    s.nose.set(0, 0, 1).applyQuaternion(ship.group.quaternion);
  }
  /** Those not seen in this step are forgotten; their places wait for others. */
  private forget(): void {
    const s = this.sights;
    for (let i = s.n - 1; i >= 0; i--) {
      if (s.list[i].seen === this.round) continue;
      const gone = s.list[i];
      s.n--;
      s.list[i] = s.list[s.n];
      s.list[s.n] = gone;
      gone.ship = null;
      if (this.mark.on === gone) this.mark.on = null;
      for (let k = 0; k < this.guns.length; k++) if (this.guns[k].gunner.on === gone) this.guns[k].gunner.on = null;
    }
  }

  /** One step, after the hulls have moved. `ask`, `call` and the sights are this step's. */
  step(): void {
    const ship = this.ship;
    const fight = ship?.combat ?? null;
    if (!ship || !fight) return;
    this.forget();
    const dt = this.ask.dt;
    const guns = this.guns;
    // What works the guns, and how well, read again only when it or a dial has changed.
    const droid = ship.fit === null ? null : ship.fit.droid;
    const had = this.had;
    if (droid !== had.droid || SHIP_GUNS.skill !== had.skill || SHIP_GUNS.better !== had.better) {
      had.droid = droid;
      had.skill = SHIP_GUNS.skill;
      had.better = SHIP_GUNS.better;
      this.grade = helperGrade(droid);
      skillInto(skillLevel(this.grade), this.skill);
    }
    for (let i = 0; i < guns.length; i++) {
      const g = guns[i];
      g.seat.down = g.parts.slot !== null && isDown(fight.cond, g.parts.slot);
      g.parts.mount.slewDeg = SHIP_GUNS.slewDeg;
      // (A gun's clock keeps what the frame was late by, for the one frame in which the wait ran out.)
      g.wait = g.wait > 0 ? g.wait - dt : 0;
      const now = g.turret.now;
      now.dt = dt;
      // A gun nobody has lies still on the ship; an aim is held on the world.
      now.withShip = i === this.yours ? SHIP_GUNS.hold === 'ship' : g.seat.hands === 'none' && !this.call.on;
      carryTurret(g.turret, g.parts.mount, ship.group.position, ship.group.quaternion);
    }
    if (this.manned && (this.mine!.seat.down || this.ask.rest)) {
      if (!this.ask.rest) this.say(`the ${this.mine!.seat.name.toLowerCase()} is knocked down`);
      this.sit(CONTROLS);
    }
    if (this.ask.rest) {
      this.lieDown();
      return;
    }
    seatHands(this.seats, this.yours, this.grade);
    ship.going(this.own);
    // (Nobody hits a ship in a jump, and it hits nobody.)
    const may = !ship.ghosted;
    let busy = 0;
    let free = 0;
    for (let i = 0; i < guns.length; i++) {
      const g = guns[i];
      const t = g.turret;
      const m = g.parts.mount;
      g.called = g.ready = false;
      if (i === this.yours) {
        this.yourGun(g);
        swingTurret(t, m);
        if (this.ask.fire && may) this.yourShot(g);
      } else if (this.call.on && isCalled(g.seat)) {
        this.callGun(g);
        // One that somebody works fires by its own clock, and what nobody works goes by the ship's (below).
        if (!g.ready || !may) continue;
        if (g.seat.hands === 'computer') this.fire(g);
        else free++;
      } else if (g.seat.hands === 'computer' && !g.seat.down) {
        const h = g.gunner;
        const w = fight.weaponOfGun(g.parts.barrels[0].gun);
        h.now.dt = dt;
        h.now.bolt = w.speed;
        h.now.range = w.range;
        // (Shown nobody, one who has somebody lets go of them: only so many fight at once.)
        const fires = stepGunnerOf(h, this.skill, t, m, mayFight(busy) ? this.sights : NOBODY, this.others(i), this.own);
        if (h.on !== null) busy++;
        swingTurret(t, m);
        if (!fires || !may || h.on === null || g.wait > 0) continue;
        this.farTo(g, h.on.pos);
        this.alongAim(g);
        this.fire(g);
      } else swingTurret(t, m);
    }
    if (free > 0) this.shipsClock(fight);
    for (let i = 0; i < guns.length; i++) pose(guns[i]);
  }
  /** Every gun back along its own ahead, as fast as it goes, and nobody at it. */
  private lieDown(): void {
    for (let i = 0; i < this.guns.length; i++) {
      const g = this.guns[i];
      const t = g.turret;
      if (g.gunner.on !== null) handsDown(g.gunner);
      const aim = this.rel.set(0, 0, 1).applyQuaternion(t.base as THREE.Quaternion);
      t.aim.x = aim.x;
      t.aim.y = aim.y;
      t.aim.z = aim.z;
      swingTurret(t, g.parts.mount);
      pose(g);
    }
  }
  /** Whom another computer is on, for this one to leave to it. */
  private others(i: number): Seen | null {
    for (let k = 0; k < this.guns.length; k++) if (k !== i && k !== this.yours && this.guns[k].gunner.on !== null) return this.guns[k].gunner.on;
    return null;
  }

  /** At your gun: the mouse, whom you are after and where your bolts should go. */
  private yourGun(g: ShipGun): void {
    const ask = this.ask;
    const t = g.turret;
    const m = g.parts.mount;
    t.now.right = ask.right;
    t.now.down = ask.down;
    turnAimOf(t);
    const mark = this.mark;
    mark.dt = ask.dt;
    mark.next = ask.next;
    mark.step(t, m, this.sights);
    this.leadOn = this.onLead = false;
    const s = mark.on;
    this.pick.far = CONVERGE;
    if (s) {
      this.leadTo(g, s);
      const way = this.out;
      // (NaN when a bolt never gets there.)
      if (LEAD.time * LEAD.speed < this.pick.range * 1.5) {
        this.lead.copy(way).add(t.pivot as THREE.Vector3);
        way.normalize();
        this.leadWay.copy(way);
        this.leadOn = true;
        this.onLead = way.x * t.aim.x + way.y * t.aim.y + way.z * t.aim.z >= Math.cos(SHIP_GUNS.snapDeg * RAD);
      }
      this.farTo(g, s.pos);
    }
  }
  /** How far off a place is from gun `g`, into `pick.far`. */
  private farTo(g: ShipGun, at: V3): void {
    const p = g.turret.pivot;
    const x = at.x - p.x;
    const y = at.y - p.y;
    const z = at.z - p.z;
    this.pick.far = Math.sqrt(x * x + y * y + z * z);
  }
  /** Your trigger: to the ring when you are on it, else to where you look, as far off as whoever you are after. */
  private yourShot(g: ShipGun): void {
    if (this.onLead) this.way.copy(this.lead);
    else this.alongAim(g);
    this.fire(g);
  }
  /** The point where gun `g` is aimed, as far off as `pick.far`, into `way`. */
  private alongAim(g: ShipGun): void {
    const t = g.turret;
    this.way.copy(t.aim as THREE.Vector3).multiplyScalar(Math.max(NEAREST, this.pick.far)).add(t.pivot as THREE.Vector3);
  }
  /** Where a bolt of gun `g` has to go to meet `s`, from the gun's middle, into `out`; `LEAD.time` the seconds it takes. */
  private leadTo(g: ShipGun, s: Seen): void {
    const w = this.ship!.combat!.weaponOfGun(g.parts.barrels[0].gun);
    this.pick.range = w.range;
    LEAD.speed = w.speed;
    LEAD.share = SHIP_FLIGHT.leadTurn;
    this.rel.copy(s.pos as THREE.Vector3).sub(g.turret.pivot as THREE.Vector3);
    leadTurningOf(this.rel, s.vel, s.acc, this.own, this.out);
  }

  /** A gun called from the controls: aimed at the mark, or at its own lead on whoever is there, and ready once it is on it. */
  private callGun(g: ShipGun): void {
    const t = g.turret;
    const m = g.parts.mount;
    g.called = true;
    handsDown(g.gunner);
    this.markOf(g);
    const way = this.out.copy(this.way).sub(t.pivot as THREE.Vector3).normalize();
    t.now.slack = 0;
    const can = reachesOf(t, m, way);
    t.aim.x = way.x;
    t.aim.y = way.y;
    t.aim.z = way.z;
    swingTurret(t, m);
    g.ready = can && m.rim !== null && way.x * t.gun.x + way.y * t.gun.y + way.z * t.gun.z >= ON_MARK;
  }
  /** The point a called gun goes for, into `way`. */
  private markOf(g: ShipGun): void {
    this.way.copy(this.call.at).add(this.ship!.group.position);
    const of = this.call.of;
    if (of === null) return;
    for (let i = 0; i < this.sights.n; i++) {
      const s = this.sights.list[i];
      if (s.ship !== of) continue;
      this.leadTo(g, s);
      if (LEAD.time >= 0) this.way.copy(this.out).add(g.turret.pivot as THREE.Vector3);
      return;
    }
  }

  /** The guns nobody works, called and on the mark: one shot by the ship's own clock, of the next of them in turn. */
  private shipsClock(fight: GunFight): void {
    const only = this.only;
    only.fill(0);
    for (let i = 0; i < this.guns.length; i++) {
      const g = this.guns[i];
      if (g.ready && g.seat.hands === 'none') for (let k = 0; k < g.parts.barrels.length; k++) only[g.parts.barrels[k].gun] = 1;
    }
    fight.only = only;
    const shot = fight.takeShot();
    fight.only = null;
    if (shot < 0) return;
    for (let i = 0; i < this.guns.length; i++) {
      const g = this.guns[i];
      for (let k = 0; k < g.parts.barrels.length; k++) {
        if (g.parts.barrels[k].gun !== shot) continue;
        this.markOf(g);
        this.pick.k = k;
        this.send(g);
      }
    }
  }
  /** Gun `g` fires by its own clock, if that lets it, at the point in `way`. */
  private fire(g: ShipGun): void {
    if (g.wait > 0 || g.parts.mount.rim === null) return;
    const ship = this.ship!;
    const fight = ship.combat!;
    fight.tally.shots++;
    g.wait += SHIP_GUNS.every * fight.slowed * (fight.stats.refire / CLASS_BASE[ship.spec.big ? 'big' : 'fighter'].refire);
    if (g.called) this.markOf(g);
    this.pick.k = g.barrel;
    g.barrel = (g.barrel + 1) % g.parts.barrels.length;
    this.send(g);
  }
  /**
   * A bolt out of barrel `pick.k` of gun `g`: to the very point where the gun is nearly round to its aim, as it is but for the
   * moment it always comes after it by, which is longer the more frames there are; and along the barrel where it is still on its way.
   */
  private send(g: ShipGun): void {
    const t = g.turret;
    const b = g.parts.barrels[this.pick.k];
    const from = this.endOf(g, this.pick.k, this.from);
    const way = this.out;
    if (t.gun.x * t.aim.x + t.gun.y * t.aim.y + t.gun.z * t.aim.z >= NEARLY) way.copy(this.way).sub(from).normalize();
    else way.copy(t.gun as THREE.Vector3);
    keepClear(t, g.parts.mount, way);
    this.shoot(b.gun, from, way);
  }
  /** Where the end of barrel `k` of a gun is now, in the world. */
  endOf(g: ShipGun, k: number, to: THREE.Vector3): THREE.Vector3 {
    return this.onGun(g, g.parts.barrels[k].at, to);
  }
  /** A place given from a gun's middle while it lies along its own ahead, as the gun points now, in the world. */
  private onGun(g: ShipGun, at: V3, to: THREE.Vector3): THREE.Vector3 {
    const t = g.turret;
    const c = Math.cos(t.el);
    const s = Math.sin(t.el);
    const x = at.x + g.parts.hinge.x;
    const y = at.y * c + at.z * s;
    const z = at.z * c - at.y * s + g.parts.hinge.z;
    const ca = Math.cos(t.az);
    const sa = Math.sin(t.az);
    to.x = x * ca + z * sa;
    to.y = y;
    to.z = z * ca - x * sa;
    return to.applyQuaternion(t.base as THREE.Quaternion).add(t.pivot as THREE.Vector3);
  }

  /** The eye at your gun, in the world, into `to`: where the model has it, as the view is turned, so that it swings with the aim and not with the barrels behind it. */
  eyeAt(frame: THREE.Quaternion, to: THREE.Vector3): THREE.Vector3 {
    const g = this.mine!;
    const e = g.parts.eye;
    to.set(e.x, e.y, e.z).applyQuaternion(frame);
    return to.add(g.turret.pivot as THREE.Vector3);
  }
  /** What holds your gun, in words, or '' while it goes where you point. */
  held(): string {
    const t = this.mine?.turret;
    if (!t || t.edge <= 0) return '';
    return t.stop === 'low' ? 'The hull is in the way' : t.stop === 'high' ? 'As high as it goes' : t.stop === 'side' ? 'As far round as it goes' : '';
  }
  /** Once for each ship: that nobody will work its guns, where there is somebody to shoot at. */
  tellNobody(): void {
    if (!this.ship || this.ship === this.told || this.grade > 0) return;
    for (let i = 0; i < this.sights.n; i++) {
      if (!this.sights.list[i].foe) continue;
      this.told = this.ship;
      this.say('nobody works the guns: the ship has no flight computer fitted');
      return;
    }
  }
}

const turnY = new THREE.Quaternion();
const turnX = new THREE.Quaternion();
/** A gun's parts as its turret stands: the base round its own up by the bearing, the body about its own across by the angle. */
function pose(g: ShipGun): void {
  const t = g.turret;
  const p = g.parts;
  turnY.x = 0;
  turnY.y = Math.sin(t.az / 2);
  turnY.z = 0;
  turnY.w = Math.cos(t.az / 2);
  p.base.quaternion.copy(p.base.userData.restTurn as THREE.Quaternion).multiply(turnY);
  if (!p.body) return;
  turnX.x = -Math.sin(t.el / 2);
  turnX.y = 0;
  turnX.z = 0;
  turnX.w = Math.cos(t.el / 2);
  p.body.quaternion.copy(p.body.userData.restTurn as THREE.Quaternion).multiply(turnX);
}
